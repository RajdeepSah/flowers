#!/usr/bin/env python3
"""Make an Apple Live Photo pair (key photo + short video) that iPhone Photos
recognises, from any JPEG/PNG still and an H.264 .mov made by ffmpeg.

An iPhone pairs a photo and a video into one Live Photo when both carry the
same "content identifier":
  * photo: Apple MakerNote tag 0x0011 (ContentIdentifier)
  * video: QuickTime key  com.apple.quicktime.content.identifier
           + a timed-metadata track holding com.apple.quicktime.still-image-time
             (marks the moment in the video that matches the photo)

Usage:
  python3 tools/livephoto.py <still.png|jpg> <video.mov> <out-name> [still_time_s]
Writes <out-name>.JPG and <out-name>.MOV (same identifier).
The .mov must already contain the identifier key; make-wallpaper.js writes it
with ffmpeg (-movflags use_metadata_tags). This script adds the photo
metadata and the still-image-time track.
"""
import struct
import sys
import uuid

from PIL import Image


# ---------- photo: JPEG with an Apple MakerNote ----------

def _ifd(entries, base_offset, endian='>'):
    """Build a TIFF IFD. entries: list of (tag, type, count, value_bytes).
    base_offset = where this IFD starts (offsets are relative to the TIFF/MakerNote start).
    Returns bytes of IFD + its data area."""
    entries = sorted(entries, key=lambda e: e[0])
    n = len(entries)
    data_start = base_offset + 2 + n * 12 + 4
    head, data = b'', b''
    for tag, typ, count, val in entries:
        if len(val) <= 4:
            head += struct.pack(endian + 'HHI', tag, typ, count) + val.ljust(4, b'\0')
        else:
            off = data_start + len(data)
            head += struct.pack(endian + 'HHII', tag, typ, count, off)
            data += val + (b'\0' if len(val) % 2 else b'')
    return struct.pack(endian + 'H', n) + head + struct.pack(endian + 'I', 0) + data


def apple_makernote(content_id):
    # "Apple iOS\0" + version 1 + "MM", then a big-endian IFD whose offsets
    # are relative to the start of the maker note.
    header = b'Apple iOS\0' + struct.pack('>H', 1) + b'MM'
    cid = content_id.encode() + b'\0'
    entries = [
        (0x0001, 9, 1, struct.pack('>i', 14)),        # MakerNoteVersion
        (0x0011, 2, len(cid), cid),                   # ContentIdentifier
    ]
    return header + _ifd(entries, len(header))


def exif_with_makernote(content_id):
    mk = apple_makernote(content_id)
    make, software = b'Apple\0', b'Lilies wallpaper\0'
    # TIFF header (8) then IFD0 at offset 8
    ifd0_entries_n = 3
    ifd0_size = 2 + ifd0_entries_n * 12 + 4 + len(make) + len(software) + (len(software) % 2)
    exif_ifd_off = 8 + ifd0_size
    ifd0 = _ifd([
        (0x010F, 2, len(make), make),
        (0x0131, 2, len(software), software),
        (0x8769, 4, 1, struct.pack('>I', exif_ifd_off)),
    ], 8)
    assert len(ifd0) == ifd0_size, (len(ifd0), ifd0_size)
    exif_ifd = _ifd([
        (0x9000, 7, 4, b'0232'),                      # ExifVersion
        (0x927C, 7, len(mk), mk),                     # MakerNote
        (0xA001, 3, 1, struct.pack('>H', 1)),         # ColorSpace sRGB
    ], exif_ifd_off)
    return b'Exif\0\0' + b'MM\0\x2a' + struct.pack('>I', 8) + ifd0 + exif_ifd


def write_photo(src, dst, content_id):
    img = Image.open(src).convert('RGB')
    img.save(dst, 'JPEG', quality=95, subsampling=0, exif=exif_with_makernote(content_id))


# ---------- video: add the still-image-time metadata track ----------

def box(typ, payload):
    return struct.pack('>I', 8 + len(payload)) + typ + payload


def fullbox(typ, version, flags, payload):
    return box(typ, struct.pack('>I', (version << 24) | flags) + payload)


def children(data, start, end):
    i = start
    while i < end:
        size, typ = struct.unpack('>I4s', data[i:i + 8])
        hdr = 8
        if size == 1:
            size = struct.unpack('>Q', data[i + 8:i + 16])[0]
            hdr = 16
        elif size == 0:
            size = end - i
        yield typ, i, size, hdr
        i += size


MATRIX = struct.pack('>9I', 0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000)


def still_time_track(track_id, movie_ts, still_s, chunk_offset):
    media_ts = 600
    sample_dur = 20  # 1/30 s
    still_movie = round(still_s * movie_ts)
    sample_movie = round(sample_dur / media_ts * movie_ts)
    total = still_movie + sample_movie

    tkhd = fullbox(b'tkhd', 0, 0x3, struct.pack('>IIIII', 0, 0, track_id, 0, total) + b'\0' * 8
                   + struct.pack('>hhhH', 0, 0, 0, 0) + MATRIX + struct.pack('>II', 0, 0))
    # edit list: empty until the still moment, then the single sample
    elst = fullbox(b'elst', 0, 0, struct.pack('>I', 2)
                   + struct.pack('>IiI', still_movie, -1, 0x10000)
                   + struct.pack('>IiI', sample_movie, 0, 0x10000))
    edts = box(b'edts', elst)
    mdhd = fullbox(b'mdhd', 0, 0, struct.pack('>IIIIHH', 0, 0, media_ts, sample_dur, 0, 0))
    name = b'Core Media Metadata'
    hdlr = fullbox(b'hdlr', 0, 0, b'mhlr' + b'meta' + b'\0' * 12 + bytes([len(name)]) + name)
    gmin = fullbox(b'gmin', 0, 0, struct.pack('>HHHHhH', 0x40, 0x8000, 0x8000, 0x8000, 0, 0))
    gmhd = box(b'gmhd', gmin)
    dinf = box(b'dinf', fullbox(b'dref', 0, 0, struct.pack('>I', 1) + fullbox(b'alis', 0, 1, b'')))
    key = b'com.apple.quicktime.still-image-time'
    keyd = box(b'keyd', b'mdta' + key)
    dtyp = box(b'dtyp', struct.pack('>II', 0, 65))  # well-known type 65 = signed 8-bit int
    keys = box(b'keys', box(struct.pack('>I', 1), keyd + dtyp))  # local key id 1
    mebx = box(b'mebx', b'\0' * 6 + struct.pack('>H', 1) + keys)
    stsd = fullbox(b'stsd', 0, 0, struct.pack('>I', 1) + mebx)
    stts = fullbox(b'stts', 0, 0, struct.pack('>III', 1, 1, sample_dur))
    stsc = fullbox(b'stsc', 0, 0, struct.pack('>IIII', 1, 1, 1, 1))
    stsz = fullbox(b'stsz', 0, 0, struct.pack('>II', 9, 1))
    stco = fullbox(b'stco', 0, 0, struct.pack('>II', 1, chunk_offset))
    stbl = box(b'stbl', stsd + stts + stsc + stsz + stco)
    minf = box(b'minf', gmhd + dinf + stbl)
    mdia = box(b'mdia', mdhd + hdlr + minf)
    return box(b'trak', tkhd + edts + mdia)


def add_still_track(src, dst, still_s):
    data = open(src, 'rb').read()
    top = list(children(data, 0, len(data)))
    moov = [b for b in top if b[0] == b'moov']
    assert moov, 'no moov box'
    _, mstart, msize, mhdr = moov[0]
    assert mstart + msize == len(data), 'moov must be the last box (do not use faststart)'
    kids = list(children(data, mstart + mhdr, mstart + msize))

    def build(chunk_offset):
        parts = []
        inserted = False
        for typ, s, size, hdr in kids:
            raw = data[s:s + size]
            if typ == b'mvhd':
                ver = raw[8]
                assert ver == 0, 'expected mvhd v0'
                movie_ts = struct.unpack('>I', raw[20:24])[0]
                next_id = struct.unpack('>I', raw[-4:])[0]
                raw = raw[:-4] + struct.pack('>I', next_id + 1)
                build.movie_ts, build.next_id = movie_ts, next_id
            parts.append((typ, raw))
        out = []
        for i, (typ, raw) in enumerate(parts):
            out.append(raw)
            nxt = parts[i + 1][0] if i + 1 < len(parts) else None
            if typ == b'trak' and nxt != b'trak' and not inserted:
                out.append(still_time_track(build.next_id, build.movie_ts, still_s, chunk_offset))
                inserted = True
        return box(b'moov', b''.join(out))

    trial = build(0)
    chunk_offset = mstart + len(trial) + 8  # sample sits right after the new mdat header
    new_moov = build(chunk_offset)
    assert len(new_moov) == len(trial)
    sample = struct.pack('>II', 9, 1) + b'\xff'  # item size, local key id 1, value -1
    with open(dst, 'wb') as f:
        f.write(data[:mstart] + new_moov + box(b'mdat', sample))


if __name__ == '__main__':
    if len(sys.argv) < 4:
        print(__doc__)
        sys.exit(1)
    still, video, out = sys.argv[1:4]
    still_s = float(sys.argv[4]) if len(sys.argv) > 4 else 1.5
    # the identifier already written into the .mov by ffmpeg is read back here
    raw = open(video, 'rb').read()
    marker = b'com.apple.quicktime.content.identifier'
    assert marker in raw, 'video has no content identifier key (see make-wallpaper.js)'
    import re
    m = re.search(rb'[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}', raw)
    content_id = m.group(0).decode() if m else str(uuid.uuid4()).upper()
    write_photo(still, out + '.JPG', content_id)
    add_still_track(video, out + '.MOV', still_s)
    print('Live Photo pair written:', out + '.JPG', out + '.MOV', 'id', content_id)
