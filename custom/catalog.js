// Flowers, wraps and ready-made bouquets for "Pick Your Own Flowers".
// cm   = real width of the bloom, so every flower has a natural size
// role = where it likes to sit: focal (centre), secondary, accent (tall, outer),
//        filler (airy, behind) or green (foliage, behind)
window.CATALOG = {
  flowers: [
    { id: 'rose-red', name: 'Red Rose', meaning: 'love & passion', role: 'focal', cm: 8.5 },
    { id: 'rose-blush', name: 'Blush Rose', meaning: 'grace & admiration', role: 'focal', cm: 8.5 },
    { id: 'rose-white', name: 'White Rose', meaning: 'new beginnings', role: 'focal', cm: 8 },
    { id: 'peony', name: 'Peony', meaning: 'romance & good fortune', role: 'focal', cm: 11.5 },
    { id: 'ranunculus', name: 'Ranunculus', meaning: 'radiance & charm', role: 'focal', cm: 8 },
    { id: 'sunflower', name: 'Sunflower', meaning: 'adoration & loyalty', role: 'focal', cm: 13 },
    { id: 'lily-pink', name: 'Stargazer Lily', meaning: 'devotion & ambition', role: 'focal', cm: 15 },
    { id: 'lily-white', name: 'White Lily', meaning: 'purity & renewal', role: 'focal', cm: 15 },
    { id: 'hydrangea', name: 'Hydrangea', meaning: 'heartfelt gratitude', role: 'focal', cm: 14 },
    { id: 'tulip-pink', name: 'Pink Tulip', meaning: 'happiness & care', role: 'secondary', cm: 5.5 },
    { id: 'tulip-yellow', name: 'Yellow Tulip', meaning: 'sunshine & cheer', role: 'secondary', cm: 5.5 },
    { id: 'marigold', name: 'Marigold', meaning: 'warmth & joy', role: 'secondary', cm: 7 },
    { id: 'daisy', name: 'Daisy', meaning: 'innocence & true love', role: 'secondary', cm: 11 },
    { id: 'bluebells', name: 'Bluebells', meaning: 'constancy & gratitude', role: 'accent', cm: 9 },
    { id: 'lavender', name: 'Lavender', meaning: 'serenity & devotion', role: 'accent', cm: 8 },
    { id: 'babys-breath', name: "Baby's Breath", meaning: 'everlasting love', role: 'filler', cm: 12 },
    { id: 'eucalyptus', name: 'Eucalyptus', meaning: 'protection & healing', role: 'green', cm: 13 },
  ],
  wraps: [
    { id: 'ivory', name: 'Ivory', note: 'blush silk ribbon' },
    { id: 'blush', name: 'Blush', note: 'ivory ribbon' },
    { id: 'kraft', name: 'Kraft', note: 'jute twine' },
    { id: 'noir', name: 'Noir', note: 'gold ribbon' },
    { id: 'none', name: 'Hand-tied', note: 'just twine' },
  ],
  // what the bouquet lies on; shadow = strength of its cast shadow, pool = warm light around it
  backdrops: [
    { id: 'dark', name: 'Evening', note: 'warm & dark', shadow: 0.55, pool: 0.08 },
    { id: 'linen', name: 'Linen', note: 'soft & natural', light: true, shadow: 0.3, pool: 0.05 },
    { id: 'marble', name: 'Marble', note: 'clean & bright', light: true, shadow: 0.26, pool: 0.04 },
    { id: 'wood', name: 'Oak', note: 'warm & rustic', shadow: 0.42, pool: 0.06 },
  ],
  presets: [
    { name: 'Love Letter', wrap: 'noir', flowers: [['rose-red', 7], ['babys-breath', 3], ['eucalyptus', 3]] },
    { name: 'Sunshine', wrap: 'kraft', flowers: [['sunflower', 3], ['tulip-yellow', 3], ['marigold', 3], ['daisy', 2], ['eucalyptus', 2]] },
    { name: 'Garden Romance', wrap: 'blush', flowers: [['peony', 3], ['rose-blush', 3], ['ranunculus', 2], ['lavender', 2], ['eucalyptus', 2], ['babys-breath', 1]] },
    { name: 'Blue Serenade', wrap: 'ivory', flowers: [['hydrangea', 2], ['rose-white', 3], ['bluebells', 3], ['lavender', 2], ['eucalyptus', 2]] },
    { name: 'Lily Grace', wrap: 'ivory', flowers: [['lily-pink', 2], ['lily-white', 2], ['rose-white', 2], ['babys-breath', 2], ['eucalyptus', 2]] },
  ],
};
