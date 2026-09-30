/**
 * Apple Dynamic Hourly Wallpaper System — Vibrant Edition
 *
 * Rich, vivid light-mesh gradients directly styled after Apple iOS dynamic wallpapers:
 * - Image 1: Seafoam Mint Green + Sage Leaf + Periwinkle + Champagne Cream
 * - Image 2: Cornflower / Royal Sky Blue + Vibrant Aqua Cyan + Warm Sunlit Ivory
 * - Image 3: Apple Radiant Sky Azure + Sea-Glass Turquoise + Crisp White Sunburst
 *
 * Designed with saturated, luminous colors so the background is clearly visible
 * and refracts beautifully through the frosted liquid glass cards without getting washed out.
 */

export const HOURLY_APPLE_GRADIENTS = [
  // ── 00:00 (12:00 AM) - Midnight Aurora & Deep Celestial Sky ──
  {
    hour: 0,
    timeLabel: '12:00 AM',
    name: 'Midnight Celestial',
    period: 'Night',
    icon: 'Moon',
    base: '#4968e6',
    colors: ['#4d69e8', '#5ce1e6', '#c4b5fd', '#fbf8ea'],
    gradient: 'radial-gradient(ellipse at 12% 15%, #4b66e4 0%, transparent 60%), radial-gradient(ellipse at 88% 22%, #5de1e6 0%, transparent 55%), radial-gradient(ellipse at 50% 88%, #fff8db 0%, transparent 60%), linear-gradient(135deg, #5b74ea 0%, #6cdbf0 60%, #fffbe4 100%)',
    orbs: [
      { color: 'rgba(75, 102, 228, 0.85)', x: '15%', y: '18%', size: '600px' },
      { color: 'rgba(93, 225, 230, 0.80)', x: '85%', y: '25%', size: '560px' },
      { color: 'rgba(255, 248, 219, 0.90)', x: '50%', y: '85%', size: '640px' },
    ]
  },

  // ── 01:00 AM - Deep Nocturne Periwinkle ──
  {
    hour: 1,
    timeLabel: '01:00 AM',
    name: 'Deep Periwinkle Glow',
    period: 'Night',
    icon: 'Moon',
    base: '#5365e3',
    colors: ['#566ae6', '#72d9f4', '#bca6fb', '#fff8dd'],
    gradient: 'radial-gradient(ellipse at 18% 14%, #5365e3 0%, transparent 60%), radial-gradient(ellipse at 82% 28%, #72d9f4 0%, transparent 55%), radial-gradient(ellipse at 45% 85%, #fff7d6 0%, transparent 60%), linear-gradient(135deg, #5d70e8 0%, #7ee0f4 58%, #fff9dc 100%)',
    orbs: [
      { color: 'rgba(83, 101, 227, 0.85)', x: '18%', y: '16%', size: '580px' },
      { color: 'rgba(114, 217, 244, 0.80)', x: '82%', y: '30%', size: '550px' },
      { color: 'rgba(255, 247, 214, 0.90)', x: '45%', y: '85%', size: '620px' },
    ]
  },

  // ── 02:00 AM - Starry Ocean Night ──
  {
    hour: 2,
    timeLabel: '02:00 AM',
    name: 'Starry Ocean Blue',
    period: 'Night',
    icon: 'Moon',
    base: '#456fe8',
    colors: ['#4772ea', '#5fe3d9', '#a9c4fe', '#fef8e2'],
    gradient: 'radial-gradient(ellipse at 25% 16%, #456fe8 0%, transparent 60%), radial-gradient(ellipse at 80% 20%, #5fe3d9 0%, transparent 55%), radial-gradient(ellipse at 50% 82%, #fef8e2 0%, transparent 60%), linear-gradient(135deg, #5078ec 0%, #6ae7df 60%, #fffbe8 100%)',
    orbs: [
      { color: 'rgba(69, 111, 232, 0.85)', x: '24%', y: '18%', size: '600px' },
      { color: 'rgba(95, 227, 217, 0.80)', x: '80%', y: '22%', size: '560px' },
      { color: 'rgba(254, 248, 226, 0.90)', x: '50%', y: '82%', size: '640px' },
    ]
  },

  // ── 03:00 AM - Moonlit Sea-Glass ──
  {
    hour: 3,
    timeLabel: '03:00 AM',
    name: 'Moonlit Sea-Glass',
    period: 'Night',
    icon: 'Moon',
    base: '#5873ec',
    colors: ['#5a75ee', '#6be5cb', '#c5d3fb', '#fff7db'],
    gradient: 'radial-gradient(ellipse at 15% 20%, #5873ec 0%, transparent 60%), radial-gradient(ellipse at 85% 18%, #6be5cb 0%, transparent 55%), radial-gradient(ellipse at 55% 85%, #fff7db 0%, transparent 60%), linear-gradient(135deg, #637df0 0%, #76ebd4 62%, #fff9e0 100%)',
    orbs: [
      { color: 'rgba(88, 115, 236, 0.85)', x: '16%', y: '20%', size: '580px' },
      { color: 'rgba(107, 229, 203, 0.80)', x: '84%', y: '20%', size: '550px' },
      { color: 'rgba(255, 247, 219, 0.90)', x: '55%', y: '85%', size: '620px' },
    ]
  },

  // ── 04:00 AM - Pre-Dawn Periwinkle (Image 2 style) ──
  {
    hour: 4,
    timeLabel: '04:00 AM',
    name: 'Pre-Dawn Periwinkle',
    period: 'Dawn',
    icon: 'Sunrise',
    base: '#5d76f8',
    colors: ['#5d76f8', '#6de1f6', '#fffde0'],
    gradient: 'radial-gradient(ellipse at 18% 15%, #5d76f8 0%, transparent 60%), radial-gradient(ellipse at 82% 25%, #6de1f6 0%, transparent 55%), radial-gradient(ellipse at 50% 85%, #fffde0 0%, transparent 60%), linear-gradient(135deg, #6780f9 0%, #7be7f8 62%, #fffde2 100%)',
    orbs: [
      { color: 'rgba(93, 118, 248, 0.85)', x: '18%', y: '16%', size: '600px' },
      { color: 'rgba(109, 225, 246, 0.80)', x: '82%', y: '26%', size: '560px' },
      { color: 'rgba(255, 253, 224, 0.90)', x: '50%', y: '85%', size: '640px' },
    ]
  },

  // ── 05:00 AM - Dawn Sunburst (Image 3 style) ──
  {
    hour: 5,
    timeLabel: '05:00 AM',
    name: 'Dawn Sunburst Sky',
    period: 'Dawn',
    icon: 'Sunrise',
    base: '#409ded',
    colors: ['#3e9eef', '#66ccf8', '#80edd8', '#ffffff'],
    gradient: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #cef0fc 32%, #68c7f9 70%, #3a97ea 100%)',
    orbs: [
      { color: 'rgba(58, 151, 234, 0.85)', x: '85%', y: '15%', size: '620px' },
      { color: 'rgba(128, 237, 216, 0.80)', x: '15%', y: '80%', size: '580px' },
      { color: 'rgba(255, 255, 255, 0.95)', x: '50%', y: '50%', size: '500px' },
    ]
  },

  // ── 06:00 AM - Sunrise Seafoam & Mint (Image 1 style) ──
  {
    hour: 6,
    timeLabel: '06:00 AM',
    name: 'Sunrise Seafoam & Mint',
    period: 'Morning',
    icon: 'Sun',
    base: '#68cca8',
    colors: ['#bac7f6', '#68cca8', '#81c79a', '#faecc4'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #bac7f6 0%, transparent 60%), radial-gradient(ellipse at 85% 20%, #68cca8 0%, transparent 55%), radial-gradient(ellipse at 80% 80%, #81c79a 0%, transparent 55%), linear-gradient(135deg, #c2cefa 0%, #72d4b2 38%, #85ce9e 70%, #faecc4 100%)',
    orbs: [
      { color: 'rgba(104, 204, 168, 0.88)', x: '85%', y: '20%', size: '600px' },
      { color: 'rgba(129, 199, 154, 0.82)', x: '80%', y: '80%', size: '560px' },
      { color: 'rgba(250, 236, 196, 0.92)', x: '20%', y: '80%', size: '620px' },
      { color: 'rgba(186, 199, 246, 0.80)', x: '15%', y: '15%', size: '540px' },
    ]
  },

  // ── 07:00 AM - Morning Azure (Image 2 style) ──
  {
    hour: 7,
    timeLabel: '07:00 AM',
    name: 'Crisp Apple Sky',
    period: 'Morning',
    icon: 'Sun',
    base: '#5879f9',
    colors: ['#5879f9', '#66c0f9', '#71e5f6', '#fffde3'],
    gradient: 'radial-gradient(ellipse at 15% 12%, #5879f9 0%, transparent 60%), radial-gradient(ellipse at 85% 24%, #71e5f6 0%, transparent 55%), radial-gradient(ellipse at 50% 88%, #fffde3 0%, transparent 60%), linear-gradient(135deg, #6484fa 0%, #7ae8f8 60%, #fffde5 100%)',
    orbs: [
      { color: 'rgba(88, 121, 249, 0.88)', x: '15%', y: '14%', size: '620px' },
      { color: 'rgba(113, 229, 246, 0.82)', x: '85%', y: '26%', size: '580px' },
      { color: 'rgba(255, 253, 227, 0.95)', x: '50%', y: '88%', size: '640px' },
    ]
  },

  // ── 08:00 AM - Apple Electric Cyan (Image 2 style) ──
  {
    hour: 8,
    timeLabel: '08:00 AM',
    name: 'Apple Electric Cyan',
    period: 'Morning',
    icon: 'Sun',
    base: '#5076f8',
    colors: ['#5378f8', '#63e2f5', '#fffce1'],
    gradient: 'radial-gradient(ellipse at 18% 15%, #5076f8 0%, transparent 60%), radial-gradient(ellipse at 82% 25%, #63e2f5 0%, transparent 55%), radial-gradient(ellipse at 48% 85%, #fffce1 0%, transparent 60%), linear-gradient(135deg, #5d81fa 0%, #72e9f8 62%, #fffde4 100%)',
    orbs: [
      { color: 'rgba(80, 118, 248, 0.88)', x: '18%', y: '16%', size: '620px' },
      { color: 'rgba(99, 226, 245, 0.82)', x: '82%', y: '25%', size: '580px' },
      { color: 'rgba(255, 252, 225, 0.95)', x: '48%', y: '85%', size: '640px' },
    ]
  },

  // ── 09:00 AM - Crystalline Sky Vignette (Image 3 style) ──
  {
    hour: 9,
    timeLabel: '09:00 AM',
    name: 'Crystalline Sky Vignette',
    period: 'Morning',
    icon: 'Sun',
    base: '#3b98ee',
    colors: ['#3b98ee', '#6acaf8', '#78edd8', '#ffffff'],
    gradient: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #c8edfc 35%, #67c5f8 72%, #3895e8 100%)',
    orbs: [
      { color: 'rgba(56, 149, 232, 0.88)', x: '88%', y: '16%', size: '620px' },
      { color: 'rgba(120, 237, 216, 0.80)', x: '14%', y: '78%', size: '580px' },
      { color: 'rgba(255, 255, 255, 0.95)', x: '50%', y: '50%', size: '500px' },
    ]
  },

  // ── 10:00 AM - Pure Sky Azure & Sea-Glass ──
  {
    hour: 10,
    timeLabel: '10:00 AM',
    name: 'Sky Azure & Sea-Glass',
    period: 'Morning',
    icon: 'Sun',
    base: '#487ef8',
    colors: ['#4b80f8', '#5ee5ee', '#7fe5cf', '#fffde3'],
    gradient: 'radial-gradient(ellipse at 20% 12%, #487ef8 0%, transparent 60%), radial-gradient(ellipse at 80% 22%, #5ee5ee 0%, transparent 55%), radial-gradient(ellipse at 50% 86%, #fffde3 0%, transparent 60%), linear-gradient(135deg, #588bfa 0%, #6fe8f3 60%, #fffde6 100%)',
    orbs: [
      { color: 'rgba(72, 126, 248, 0.88)', x: '20%', y: '14%', size: '620px' },
      { color: 'rgba(94, 229, 238, 0.82)', x: '80%', y: '24%', size: '580px' },
      { color: 'rgba(255, 253, 227, 0.95)', x: '50%', y: '86%', size: '640px' },
    ]
  },

  // ── 11:00 AM - High Morning Radiance (Image 2 style) ──
  {
    hour: 11,
    timeLabel: '11:00 AM',
    name: 'High Morning Radiance',
    period: 'Morning',
    icon: 'Sun',
    base: '#5876f9',
    colors: ['#5876f9', '#6be3f5', '#fffde1'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #5876f9 0%, transparent 60%), radial-gradient(ellipse at 85% 20%, #6be3f5 0%, transparent 55%), radial-gradient(ellipse at 50% 88%, #fffde1 0%, transparent 60%), linear-gradient(135deg, #6682fa 0%, #7ce8f7 60%, #fffde5 100%)',
    orbs: [
      { color: 'rgba(88, 118, 249, 0.88)', x: '16%', y: '16%', size: '620px' },
      { color: 'rgba(107, 227, 245, 0.82)', x: '84%', y: '22%', size: '580px' },
      { color: 'rgba(255, 253, 225, 0.95)', x: '50%', y: '88%', size: '640px' },
    ]
  },

  // ── 12:00 PM - Midday Crystalline Sunburst (Image 3 style) ──
  {
    hour: 12,
    timeLabel: '12:00 PM',
    name: 'Midday Crystalline Sunburst',
    period: 'Afternoon',
    icon: 'Sun',
    base: '#3a95eb',
    colors: ['#3a95eb', '#67c5f8', '#7ae9d7', '#ffffff'],
    gradient: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #c5eafb 34%, #60c1f6 72%, #3895e8 100%)',
    orbs: [
      { color: 'rgba(56, 149, 232, 0.88)', x: '88%', y: '18%', size: '620px' },
      { color: 'rgba(122, 233, 215, 0.80)', x: '14%', y: '80%', size: '580px' },
      { color: 'rgba(255, 255, 255, 0.96)', x: '50%', y: '50%', size: '520px' },
    ]
  },

  // ── 01:00 PM - Afternoon Apple Sky (Image 2 style) ──
  {
    hour: 13,
    timeLabel: '01:00 PM',
    name: 'Afternoon Apple Sky',
    period: 'Afternoon',
    icon: 'Sun',
    base: '#5377f8',
    colors: ['#5377f8', '#66e2f6', '#fffce0'],
    gradient: 'radial-gradient(ellipse at 18% 14%, #5377f8 0%, transparent 60%), radial-gradient(ellipse at 82% 26%, #66e2f6 0%, transparent 55%), radial-gradient(ellipse at 50% 86%, #fffce0 0%, transparent 60%), linear-gradient(135deg, #6082f9 0%, #79e8f8 60%, #fffde4 100%)',
    orbs: [
      { color: 'rgba(83, 119, 248, 0.88)', x: '18%', y: '16%', size: '620px' },
      { color: 'rgba(102, 226, 246, 0.82)', x: '82%', y: '26%', size: '580px' },
      { color: 'rgba(255, 252, 224, 0.95)', x: '50%', y: '86%', size: '640px' },
    ]
  },

  // ── 02:00 PM - Sage Leaf & Seafoam Mint (Image 1 style) ──
  {
    hour: 14,
    timeLabel: '02:00 PM',
    name: 'Sage Leaf & Seafoam',
    period: 'Afternoon',
    icon: 'Sun',
    base: '#68cca8',
    colors: ['#bac7f6', '#68cca8', '#81c79a', '#faecc4'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #bac7f6 0%, transparent 60%), radial-gradient(ellipse at 85% 20%, #68cca8 0%, transparent 55%), radial-gradient(ellipse at 80% 80%, #81c79a 0%, transparent 55%), linear-gradient(135deg, #c2cefa 0%, #72d4b2 38%, #85ce9e 70%, #faecc4 100%)',
    orbs: [
      { color: 'rgba(104, 204, 168, 0.88)', x: '85%', y: '20%', size: '600px' },
      { color: 'rgba(129, 199, 154, 0.82)', x: '80%', y: '80%', size: '560px' },
      { color: 'rgba(250, 236, 196, 0.92)', x: '20%', y: '80%', size: '620px' },
      { color: 'rgba(186, 199, 246, 0.80)', x: '15%', y: '15%', size: '540px' },
    ]
  },

  // ── 03:00 PM - Coastal Mint & Champagne (Image 1 style) ──
  {
    hour: 15,
    timeLabel: '03:00 PM',
    name: 'Coastal Mint & Champagne',
    period: 'Afternoon',
    icon: 'Sun',
    base: '#66c9a9',
    colors: ['#b4c4f8', '#66c9a9', '#7fc597', '#f8e9bf'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #b4c4f8 0%, transparent 60%), radial-gradient(ellipse at 85% 20%, #66c9a9 0%, transparent 55%), radial-gradient(ellipse at 80% 82%, #7fc597 0%, transparent 55%), linear-gradient(135deg, #beccfb 0%, #70d2b2 38%, #84cb9b 70%, #faecc1 100%)',
    orbs: [
      { color: 'rgba(102, 201, 169, 0.88)', x: '85%', y: '20%', size: '600px' },
      { color: 'rgba(127, 197, 151, 0.82)', x: '80%', y: '82%', size: '560px' },
      { color: 'rgba(248, 233, 191, 0.92)', x: '20%', y: '80%', size: '620px' },
      { color: 'rgba(180, 196, 248, 0.80)', x: '15%', y: '15%', size: '540px' },
    ]
  },

  // ── 04:00 PM - Late Afternoon Azure & Cyan (Image 2 style) ──
  {
    hour: 16,
    timeLabel: '04:00 PM',
    name: 'Late Afternoon Azure',
    period: 'Afternoon',
    icon: 'Sun',
    base: '#5876f8',
    colors: ['#5876f8', '#68e2f6', '#fffce0'],
    gradient: 'radial-gradient(ellipse at 16% 15%, #5876f8 0%, transparent 60%), radial-gradient(ellipse at 84% 24%, #68e2f6 0%, transparent 55%), radial-gradient(ellipse at 50% 86%, #fffce0 0%, transparent 60%), linear-gradient(135deg, #6482f9 0%, #7be7f8 60%, #fffde4 100%)',
    orbs: [
      { color: 'rgba(88, 118, 248, 0.88)', x: '16%', y: '16%', size: '620px' },
      { color: 'rgba(104, 226, 246, 0.82)', x: '84%', y: '24%', size: '580px' },
      { color: 'rgba(255, 252, 224, 0.95)', x: '50%', y: '86%', size: '640px' },
    ]
  },

  // ── 05:00 PM - Golden Hour Glow (Image 2 + Warm Amber) ──
  {
    hour: 17,
    timeLabel: '05:00 PM',
    name: 'Golden Hour Sky',
    period: 'Evening',
    icon: 'Sunset',
    base: '#5675f8',
    colors: ['#5675f8', '#6ee3f5', '#fed7aa', '#fff7db'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #5675f8 0%, transparent 60%), radial-gradient(ellipse at 85% 20%, #6ee3f5 0%, transparent 55%), radial-gradient(ellipse at 50% 85%, #ffedd5 0%, transparent 60%), linear-gradient(135deg, #6380fa 0%, #7ee7f7 55%, #fed7aa 85%, #fffbeb 100%)',
    orbs: [
      { color: 'rgba(86, 117, 248, 0.88)', x: '16%', y: '16%', size: '620px' },
      { color: 'rgba(110, 227, 245, 0.82)', x: '84%', y: '22%', size: '580px' },
      { color: 'rgba(254, 215, 170, 0.88)', x: '50%', y: '85%', size: '640px' },
    ]
  },

  // ── 06:00 PM - Sunset Horizon (Image 2 + Twilight Peach) ──
  {
    hour: 18,
    timeLabel: '06:00 PM',
    name: 'Sunset Sky Horizon',
    period: 'Evening',
    icon: 'Sunset',
    base: '#5973f7',
    colors: ['#5973f7', '#6ce2f5', '#fca5a5', '#fff7db'],
    gradient: 'radial-gradient(ellipse at 18% 14%, #5973f7 0%, transparent 60%), radial-gradient(ellipse at 82% 25%, #6ce2f5 0%, transparent 55%), radial-gradient(ellipse at 50% 86%, #fee2e2 0%, transparent 60%), linear-gradient(135deg, #667ffa 0%, #7fe6f7 54%, #fecaca 82%, #fff8e7 100%)',
    orbs: [
      { color: 'rgba(89, 115, 247, 0.88)', x: '18%', y: '15%', size: '620px' },
      { color: 'rgba(108, 226, 245, 0.82)', x: '82%', y: '25%', size: '580px' },
      { color: 'rgba(254, 202, 202, 0.86)', x: '50%', y: '86%', size: '640px' },
    ]
  },

  // ── 07:00 PM (19:00 - Current Time!) - Dusk Periwinkle Sky (Image 2 style) ──
  {
    hour: 19,
    timeLabel: '07:00 PM',
    name: 'Dusk Periwinkle Sky',
    period: 'Evening',
    icon: 'Moon',
    base: '#5b7cf8',
    colors: ['#5b7cf8', '#6ce2f6', '#fffde2'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #5b7cf8 0%, transparent 60%), radial-gradient(ellipse at 85% 25%, #6ce2f6 0%, transparent 55%), radial-gradient(ellipse at 50% 85%, #fffde2 0%, transparent 60%), linear-gradient(135deg, #6686f9 0%, #7de7f8 60%, #fffde5 100%)',
    orbs: [
      { color: 'rgba(91, 124, 248, 0.88)', x: '16%', y: '16%', size: '620px' },
      { color: 'rgba(108, 226, 246, 0.82)', x: '84%', y: '25%', size: '580px' },
      { color: 'rgba(255, 253, 226, 0.95)', x: '50%', y: '85%', size: '640px' },
    ]
  },

  // ── 08:00 PM - Twilight Cyan & Periwinkle ──
  {
    hour: 20,
    timeLabel: '08:00 PM',
    name: 'Twilight Cyan & Periwinkle',
    period: 'Evening',
    icon: 'Moon',
    base: '#536ae8',
    colors: ['#536ae8', '#60dcf2', '#c7d2fe', '#fff8dd'],
    gradient: 'radial-gradient(ellipse at 18% 15%, #536ae8 0%, transparent 60%), radial-gradient(ellipse at 82% 25%, #60dcf2 0%, transparent 55%), radial-gradient(ellipse at 50% 85%, #fff8dd 0%, transparent 60%), linear-gradient(135deg, #5e74eb 0%, #74e2f5 58%, #fffadd 100%)',
    orbs: [
      { color: 'rgba(83, 106, 232, 0.88)', x: '18%', y: '16%', size: '600px' },
      { color: 'rgba(96, 220, 242, 0.82)', x: '82%', y: '26%', size: '560px' },
      { color: 'rgba(255, 248, 221, 0.92)', x: '50%', y: '85%', size: '640px' },
    ]
  },

  // ── 09:00 PM - Evening Indigo Glow ──
  {
    hour: 21,
    timeLabel: '09:00 PM',
    name: 'Evening Indigo Glow',
    period: 'Night',
    icon: 'Moon',
    base: '#4c62e6',
    colors: ['#4c62e6', '#5ee1ea', '#b9a8f8', '#fff8dd'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #4c62e6 0%, transparent 60%), radial-gradient(ellipse at 85% 20%, #5ee1ea 0%, transparent 55%), radial-gradient(ellipse at 50% 85%, #fff8dd 0%, transparent 60%), linear-gradient(135deg, #586de8 0%, #70e6ee 58%, #fffadd 100%)',
    orbs: [
      { color: 'rgba(76, 98, 230, 0.88)', x: '16%', y: '16%', size: '600px' },
      { color: 'rgba(94, 225, 234, 0.82)', x: '84%', y: '22%', size: '560px' },
      { color: 'rgba(255, 248, 221, 0.92)', x: '50%', y: '85%', size: '640px' },
    ]
  },

  // ── 10:00 PM - Nocturne Starlight (Image 3 style) ──
  {
    hour: 22,
    timeLabel: '10:00 PM',
    name: 'Nocturne Starlight Vignette',
    period: 'Night',
    icon: 'Moon',
    base: '#3a87e6',
    colors: ['#3a87e6', '#59beee', '#78e2db', '#ffffff'],
    gradient: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #cbe7fc 34%, #5cbcf2 72%, #3583e0 100%)',
    orbs: [
      { color: 'rgba(53, 131, 224, 0.88)', x: '86%', y: '18%', size: '620px' },
      { color: 'rgba(120, 226, 219, 0.80)', x: '14%', y: '80%', size: '580px' },
      { color: 'rgba(255, 255, 255, 0.95)', x: '50%', y: '50%', size: '500px' },
    ]
  },

  // ── 11:00 PM - Late Night Celestial Glow ──
  {
    hour: 23,
    timeLabel: '11:00 PM',
    name: 'Late Night Celestial',
    period: 'Night',
    icon: 'Moon',
    base: '#4864e4',
    colors: ['#4a66e6', '#5ce0e8', '#c4b5fd', '#fff7db'],
    gradient: 'radial-gradient(ellipse at 20% 15%, #4864e4 0%, transparent 60%), radial-gradient(ellipse at 80% 22%, #5ce0e8 0%, transparent 55%), radial-gradient(ellipse at 50% 88%, #fff7db 0%, transparent 60%), linear-gradient(135deg, #5672e8 0%, #6ee4ec 58%, #fff9dc 100%)',
    orbs: [
      { color: 'rgba(72, 100, 228, 0.88)', x: '20%', y: '16%', size: '600px' },
      { color: 'rgba(92, 224, 232, 0.82)', x: '80%', y: '24%', size: '560px' },
      { color: 'rgba(255, 247, 219, 0.92)', x: '50%', y: '88%', size: '640px' },
    ]
  },
];

/**
 * Get current system hour gradient
 */
export function getCurrentHourGradient() {
  const currentHour = new Date().getHours();
  return HOURLY_APPLE_GRADIENTS[currentHour] || HOURLY_APPLE_GRADIENTS[12];
}

/**
 * Get gradient preset for a specific hour (0-23)
 */
export function getHourlyGradient(hour) {
  const safeHour = ((hour % 24) + 24) % 24;
  return HOURLY_APPLE_GRADIENTS[safeHour];
}
