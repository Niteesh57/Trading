/**
 * Apple Dynamic Hourly Wallpaper System — Distinct Palette Edition
 *
 * A 24-hour light arc where every hour owns a clearly different hue, so the
 * "Preview 24-Hour Cycle" swatches never look like duplicates:
 *
 *   deep indigo night → violet pre-dawn → peach dawn → mint morning →
 *   sky/azure midday → golden + sage afternoon → amber/peach dusk →
 *   periwinkle → indigo night
 *
 * Each entry keeps the same shape: base, colors, gradient, orbs.
 * Gradients stay light and airy so frosted glass cards keep their contrast.
 */

import { getUSEasternHour } from '../utils/usEasternTime';

export const HOURLY_APPLE_GRADIENTS = [
  // ── 00:00 — deep indigo night ──
  {
    hour: 0,
    timeLabel: '12:00 AM',
    name: 'Midnight Celestial',
    period: 'Night',
    icon: 'Moon',
    base: '#3b4fa8',
    colors: ['#3b4fa8', '#6d5bd0', '#2f6f9e', '#e9e6f7'],
    gradient: 'radial-gradient(ellipse at 12% 15%, #3b4fa8 0%, transparent 62%), radial-gradient(ellipse at 88% 22%, #6d5bd0 0%, transparent 58%), radial-gradient(ellipse at 50% 88%, #e9e6f7 0%, transparent 60%), linear-gradient(135deg, #2f4aa0 0%, #5b4fc0 62%, #b9b4e8 100%)',
    orbs: [
      { color: 'rgba(59, 79, 168, 0.88)', x: '12%', y: '16%', size: '620px' },
      { color: 'rgba(109, 91, 208, 0.82)', x: '88%', y: '24%', size: '580px' },
      { color: 'rgba(233, 230, 247, 0.92)', x: '50%', y: '88%', size: '640px' },
    ],
  },

  // ── 01:00 — violet periwinkle ──
  {
    hour: 1,
    timeLabel: '01:00 AM',
    name: 'Deep Periwinkle Glow',
    period: 'Night',
    icon: 'Moon',
    base: '#4a52c4',
    colors: ['#4a52c4', '#8f7fe8', '#b3a8f0', '#efeafd'],
    gradient: 'radial-gradient(ellipse at 18% 14%, #4a52c4 0%, transparent 62%), radial-gradient(ellipse at 82% 28%, #8f7fe8 0%, transparent 58%), radial-gradient(ellipse at 45% 85%, #efeafd 0%, transparent 60%), linear-gradient(135deg, #4f57c9 0%, #8b7ce9 64%, #d9d3f8 100%)',
    orbs: [
      { color: 'rgba(74, 82, 196, 0.88)', x: '18%', y: '14%', size: '600px' },
      { color: 'rgba(143, 127, 232, 0.82)', x: '82%', y: '28%', size: '560px' },
      { color: 'rgba(239, 234, 253, 0.92)', x: '45%', y: '85%', size: '640px' },
    ],
  },

  // ── 02:00 — deep ocean blue + teal ──
  {
    hour: 2,
    timeLabel: '02:00 AM',
    name: 'Starry Ocean Blue',
    period: 'Night',
    icon: 'Moon',
    base: '#1f5f8f',
    colors: ['#1f5f8f', '#2f8fb0', '#1b4f7a', '#dff2f7'],
    gradient: 'radial-gradient(ellipse at 25% 16%, #1f5f8f 0%, transparent 62%), radial-gradient(ellipse at 80% 20%, #2f8fb0 0%, transparent 58%), radial-gradient(ellipse at 50% 82%, #dff2f7 0%, transparent 60%), linear-gradient(135deg, #17456b 0%, #2b7fa5 62%, #a8dbe8 100%)',
    orbs: [
      { color: 'rgba(31, 95, 143, 0.88)', x: '25%', y: '16%', size: '620px' },
      { color: 'rgba(47, 143, 176, 0.82)', x: '80%', y: '20%', size: '580px' },
      { color: 'rgba(223, 242, 247, 0.92)', x: '50%', y: '82%', size: '640px' },
    ],
  },

  // ── 03:00 — sea-glass teal ──
  {
    hour: 3,
    timeLabel: '03:00 AM',
    name: 'Moonlit Sea-Glass',
    period: 'Night',
    icon: 'Moon',
    base: '#2f7d7a',
    colors: ['#2f7d7a', '#5fb3a8', '#204f52', '#e3f5ef'],
    gradient: 'radial-gradient(ellipse at 15% 20%, #2f7d7a 0%, transparent 62%), radial-gradient(ellipse at 85% 18%, #5fb3a8 0%, transparent 58%), radial-gradient(ellipse at 55% 85%, #e3f5ef 0%, transparent 60%), linear-gradient(135deg, #235f5e 0%, #4fae9f 62%, #bfe8dc 100%)',
    orbs: [
      { color: 'rgba(47, 125, 122, 0.88)', x: '15%', y: '20%', size: '600px' },
      { color: 'rgba(95, 179, 168, 0.82)', x: '85%', y: '18%', size: '560px' },
      { color: 'rgba(227, 245, 239, 0.92)', x: '55%', y: '85%', size: '640px' },
    ],
  },

  // ── 04:00 — violet → blush pre-dawn ──
  {
    hour: 4,
    timeLabel: '04:00 AM',
    name: 'Pre-Dawn Periwinkle',
    period: 'Dawn',
    icon: 'Sunrise',
    base: '#6b5bb5',
    colors: ['#6b5bb5', '#c98fb0', '#f0b7a0', '#fdeee6'],
    gradient: 'radial-gradient(ellipse at 18% 15%, #6b5bb5 0%, transparent 62%), radial-gradient(ellipse at 82% 25%, #c98fb0 0%, transparent 58%), radial-gradient(ellipse at 50% 85%, #fdeee6 0%, transparent 58%), linear-gradient(135deg, #6f5cba 0%, #b98bb6 60%, #f6cdbd 100%)',
    orbs: [
      { color: 'rgba(107, 91, 181, 0.88)', x: '18%', y: '15%', size: '620px' },
      { color: 'rgba(201, 143, 176, 0.82)', x: '82%', y: '25%', size: '580px' },
      { color: 'rgba(253, 238, 230, 0.94)', x: '50%', y: '85%', size: '640px' },
    ],
  },

  // ── 05:00 — warm dawn blush → gold ──
  {
    hour: 5,
    timeLabel: '05:00 AM',
    name: 'Dawn Sunburst Sky',
    period: 'Dawn',
    icon: 'Sunrise',
    base: '#e08a5a',
    colors: ['#e08a5a', '#f2b06a', '#f7d9a8', '#fff4e2'],
    gradient: 'radial-gradient(circle at 50% 72%, #fff4e2 0%, transparent 58%), radial-gradient(ellipse at 20% 90%, #f7d9a8 0%, transparent 55%), radial-gradient(ellipse at 80% 80%, #f2b06a 0%, transparent 58%), linear-gradient(135deg, #d97b52 0%, #f0a86a 60%, #ffe7c4 100%)',
    orbs: [
      { color: 'rgba(224, 138, 90, 0.86)', x: '18%', y: '18%', size: '600px' },
      { color: 'rgba(247, 217, 168, 0.88)', x: '82%', y: '78%', size: '580px' },
      { color: 'rgba(255, 244, 226, 0.94)', x: '50%', y: '70%', size: '620px' },
    ],
  },

  // ── 06:00 — mint green + peach ──
  {
    hour: 6,
    timeLabel: '06:00 AM',
    name: 'Sunrise Seafoam & Mint',
    period: 'Morning',
    icon: 'Sun',
    base: '#5fbf9b',
    colors: ['#5fbf9b', '#a9e0c6', '#f6c9a0', '#fdf3e3'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #a9e0c6 0%, transparent 60%), radial-gradient(ellipse at 85% 20%, #5fbf9b 0%, transparent 58%), radial-gradient(ellipse at 80% 80%, #f6c9a0 0%, transparent 58%), linear-gradient(135deg, #9fe0c4 0%, #63c4a0 58%, #f8d3ac 100%)',
    orbs: [
      { color: 'rgba(95, 191, 155, 0.88)', x: '85%', y: '20%', size: '600px' },
      { color: 'rgba(169, 224, 198, 0.82)', x: '15%', y: '15%', size: '560px' },
      { color: 'rgba(246, 201, 160, 0.88)', x: '80%', y: '80%', size: '620px' },
    ],
  },

  // ── 07:00 — clear sky blue ──
  {
    hour: 7,
    timeLabel: '07:00 AM',
    name: 'Crisp Apple Sky',
    period: 'Morning',
    icon: 'Sun',
    base: '#4d86e8',
    colors: ['#4d86e8', '#9fc6f5', '#cfe4fa', '#f3f8fd'],
    gradient: 'radial-gradient(ellipse at 15% 12%, #4d86e8 0%, transparent 62%), radial-gradient(ellipse at 85% 24%, #9fc6f5 0%, transparent 58%), radial-gradient(ellipse at 50% 88%, #f3f8fd 0%, transparent 60%), linear-gradient(135deg, #5a90ea 0%, #a9c9f6 64%, #eaf3fd 100%)',
    orbs: [
      { color: 'rgba(77, 134, 232, 0.88)', x: '15%', y: '12%', size: '620px' },
      { color: 'rgba(159, 198, 245, 0.82)', x: '85%', y: '24%', size: '580px' },
      { color: 'rgba(243, 248, 253, 0.94)', x: '50%', y: '88%', size: '640px' },
    ],
  },

  // ── 08:00 — turquoise / teal cyan ──
  {
    hour: 8,
    timeLabel: '08:00 AM',
    name: 'Apple Electric Cyan',
    period: 'Morning',
    icon: 'Sun',
    base: '#12c4b4',
    colors: ['#12c4b4', '#5fe8dc', '#a8f2e8', '#e6faf6'],
    gradient: 'radial-gradient(ellipse at 18% 15%, #12c4b4 0%, transparent 62%), radial-gradient(ellipse at 82% 25%, #5fe8dc 0%, transparent 58%), radial-gradient(ellipse at 48% 85%, #e6faf6 0%, transparent 60%), linear-gradient(135deg, #1cccbc 0%, #7ff0e4 62%, #d9faf4 100%)',
    orbs: [
      { color: 'rgba(18, 196, 180, 0.88)', x: '18%', y: '15%', size: '620px' },
      { color: 'rgba(95, 232, 220, 0.82)', x: '82%', y: '25%', size: '580px' },
      { color: 'rgba(230, 250, 246, 0.94)', x: '48%', y: '85%', size: '640px' },
    ],
  },

  // ── 09:00 — azure blue with a warm sun glow ──
  {
    hour: 9,
    timeLabel: '09:00 AM',
    name: 'Azure Sun',
    period: 'Morning',
    icon: 'Sun',
    base: '#3f8fe0',
    colors: ['#3f8fe0', '#8fc6f2', '#ffe1a0', '#eaf4fd'],
    gradient: 'radial-gradient(circle at 76% 24%, #ffe1a0 0%, transparent 46%), radial-gradient(ellipse at 18% 22%, #3f8fe0 0%, transparent 62%), radial-gradient(ellipse at 50% 88%, #d6ecfb 0%, transparent 58%), linear-gradient(135deg, #5ba0ea 0%, #93c8f3 60%, #eaf4fd 100%)',
    orbs: [
      { color: 'rgba(255, 225, 160, 0.88)', x: '76%', y: '24%', size: '560px' },
      { color: 'rgba(63, 143, 224, 0.86)', x: '18%', y: '22%', size: '620px' },
      { color: 'rgba(214, 236, 251, 0.90)', x: '50%', y: '88%', size: '640px' },
    ],
  },

  // ── 10:00 — azure + aqua green ──
  {
    hour: 10,
    timeLabel: '10:00 AM',
    name: 'Sky Azure & Sea-Glass',
    period: 'Morning',
    icon: 'Sun',
    base: '#2f86e6',
    colors: ['#2f86e6', '#5ec8dc', '#8fe8d8', '#eafaf6'],
    gradient: 'radial-gradient(ellipse at 20% 12%, #2f86e6 0%, transparent 62%), radial-gradient(ellipse at 80% 22%, #5ec8dc 0%, transparent 58%), radial-gradient(ellipse at 50% 86%, #8fe8d8 0%, transparent 58%), linear-gradient(135deg, #3a90ea 0%, #6fd2e0 58%, #c6efe6 100%)',
    orbs: [
      { color: 'rgba(47, 134, 230, 0.88)', x: '20%', y: '12%', size: '620px' },
      { color: 'rgba(94, 200, 220, 0.82)', x: '80%', y: '22%', size: '580px' },
      { color: 'rgba(143, 232, 216, 0.86)', x: '50%', y: '86%', size: '620px' },
    ],
  },

  // ── 11:00 — cool bright high morning ──
  {
    hour: 11,
    timeLabel: '11:00 AM',
    name: 'High Morning Radiance',
    period: 'Morning',
    icon: 'Sun',
    base: '#6fa8ee',
    colors: ['#6fa8ee', '#bcdcf8', '#e8f4fe', '#ffffff'],
    gradient: 'radial-gradient(ellipse at 50% 8%, #ffffff 0%, transparent 56%), radial-gradient(ellipse at 16% 30%, #6fa8ee 0%, transparent 60%), radial-gradient(ellipse at 84% 78%, #bcdcf8 0%, transparent 58%), linear-gradient(135deg, #8dbcf2 0%, #cfe7fb 62%, #f8fcff 100%)',
    orbs: [
      { color: 'rgba(255, 255, 255, 0.95)', x: '50%', y: '8%', size: '580px' },
      { color: 'rgba(111, 168, 238, 0.86)', x: '16%', y: '30%', size: '620px' },
      { color: 'rgba(188, 220, 248, 0.82)', x: '84%', y: '78%', size: '580px' },
    ],
  },

  // ── 12:00 — golden sunburst ──
  {
    hour: 12,
    timeLabel: '12:00 PM',
    name: 'Midday Crystalline Sunburst',
    period: 'Afternoon',
    icon: 'Sun',
    base: '#f0c96a',
    colors: ['#f0c96a', '#ffe9b8', '#fff7e2', '#ffffff'],
    gradient: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #fff3cf 26%, #ffdd94 56%, #f2c063 100%)',
    orbs: [
      { color: 'rgba(255, 255, 255, 0.96)', x: '50%', y: '50%', size: '560px' },
      { color: 'rgba(255, 221, 148, 0.88)', x: '82%', y: '20%', size: '600px' },
      { color: 'rgba(242, 192, 99, 0.82)', x: '16%', y: '82%', size: '600px' },
    ],
  },

  // ── 13:00 — warm clear sky ──
  {
    hour: 13,
    timeLabel: '01:00 PM',
    name: 'Afternoon Apple Sky',
    period: 'Afternoon',
    icon: 'Sun',
    base: '#4f8ce8',
    colors: ['#4f8ce8', '#9cc8f2', '#f2e2bc', '#fdf6e8'],
    gradient: 'radial-gradient(ellipse at 18% 14%, #4f8ce8 0%, transparent 62%), radial-gradient(ellipse at 82% 26%, #9cc8f2 0%, transparent 58%), radial-gradient(ellipse at 50% 90%, #f2e2bc 0%, transparent 58%), linear-gradient(135deg, #5b95ec 0%, #a9cff5 60%, #f6e9c8 100%)',
    orbs: [
      { color: 'rgba(79, 140, 232, 0.88)', x: '18%', y: '14%', size: '620px' },
      { color: 'rgba(156, 200, 242, 0.82)', x: '82%', y: '26%', size: '580px' },
      { color: 'rgba(242, 226, 188, 0.88)', x: '50%', y: '90%', size: '640px' },
    ],
  },

  // ── 14:00 — sage / olive green ──
  {
    hour: 14,
    timeLabel: '02:00 PM',
    name: 'Sage Leaf & Seafoam',
    period: 'Afternoon',
    icon: 'Sun',
    base: '#a3b55e',
    colors: ['#a3b55e', '#cbd68e', '#ece0ae', '#fbf4dc'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #cbd68e 0%, transparent 60%), radial-gradient(ellipse at 85% 20%, #a3b55e 0%, transparent 58%), radial-gradient(ellipse at 80% 82%, #ece0ae 0%, transparent 58%), linear-gradient(135deg, #cdd890 0%, #a8ba63 58%, #f0e6b8 100%)',
    orbs: [
      { color: 'rgba(163, 181, 94, 0.88)', x: '85%', y: '20%', size: '600px' },
      { color: 'rgba(203, 214, 142, 0.84)', x: '15%', y: '15%', size: '560px' },
      { color: 'rgba(236, 224, 174, 0.88)', x: '80%', y: '82%', size: '620px' },
    ],
  },

  // ── 15:00 — champagne gold + mint accent ──
  {
    hour: 15,
    timeLabel: '03:00 PM',
    name: 'Coastal Mint & Champagne',
    period: 'Afternoon',
    icon: 'Sun',
    base: '#e0cf9a',
    colors: ['#8fcbb0', '#e0cf9a', '#f2e4bc', '#fff8e8'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #8fcbb0 0%, transparent 58%), radial-gradient(ellipse at 85% 25%, #e8d4a0 0%, transparent 58%), radial-gradient(ellipse at 60% 85%, #fff8e8 0%, transparent 58%), linear-gradient(135deg, #cfe4cb 0%, #ecd9a8 62%, #fff9ea 100%)',
    orbs: [
      { color: 'rgba(143, 203, 176, 0.86)', x: '15%', y: '15%', size: '580px' },
      { color: 'rgba(232, 212, 160, 0.88)', x: '85%', y: '25%', size: '600px' },
      { color: 'rgba(255, 248, 232, 0.92)', x: '60%', y: '85%', size: '620px' },
    ],
  },

  // ── 16:00 — deep azure with warm base ──
  {
    hour: 16,
    timeLabel: '04:00 PM',
    name: 'Late Afternoon Azure',
    period: 'Afternoon',
    icon: 'Sun',
    base: '#3f7fd8',
    colors: ['#3f7fd8', '#6fb8e8', '#cfe4f5', '#f2e2c8'],
    gradient: 'radial-gradient(ellipse at 16% 15%, #3f7fd8 0%, transparent 62%), radial-gradient(ellipse at 84% 24%, #6fb8e8 0%, transparent 58%), radial-gradient(ellipse at 50% 88%, #f2e2c8 0%, transparent 58%), linear-gradient(135deg, #4a88de 0%, #7fc0ea 60%, #e2eef8 100%)',
    orbs: [
      { color: 'rgba(63, 127, 216, 0.88)', x: '16%', y: '15%', size: '620px' },
      { color: 'rgba(111, 184, 232, 0.82)', x: '84%', y: '24%', size: '580px' },
      { color: 'rgba(242, 226, 200, 0.88)', x: '50%', y: '88%', size: '640px' },
    ],
  },

  // ── 17:00 — golden hour amber ──
  {
    hour: 17,
    timeLabel: '05:00 PM',
    name: 'Golden Hour Sky',
    period: 'Evening',
    icon: 'Sunset',
    base: '#e8a34a',
    colors: ['#e8a34a', '#f5c078', '#f8dcae', '#fff5e2'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #f0b45c 0%, transparent 60%), radial-gradient(ellipse at 85% 20%, #e88f3f 0%, transparent 58%), radial-gradient(ellipse at 50% 85%, #fff5e2 0%, transparent 58%), linear-gradient(135deg, #f2b862 0%, #e8933f 58%, #ffe4b8 100%)',
    orbs: [
      { color: 'rgba(240, 180, 92, 0.88)', x: '15%', y: '15%', size: '620px' },
      { color: 'rgba(232, 143, 63, 0.84)', x: '85%', y: '20%', size: '580px' },
      { color: 'rgba(255, 245, 226, 0.92)', x: '50%', y: '85%', size: '640px' },
    ],
  },

  // ── 18:00 — coral / peach sunset ──
  {
    hour: 18,
    timeLabel: '06:00 PM',
    name: 'Sunset Sky Horizon',
    period: 'Evening',
    icon: 'Sunset',
    base: '#e8785f',
    colors: ['#e8785f', '#f2a184', '#f8c8a8', '#fde8dc'],
    gradient: 'radial-gradient(ellipse at 18% 14%, #e8785f 0%, transparent 60%), radial-gradient(ellipse at 82% 25%, #f2a184 0%, transparent 58%), radial-gradient(ellipse at 50% 88%, #fde8dc 0%, transparent 58%), linear-gradient(135deg, #ea7f66 0%, #f3a98c 62%, #fbd9c4 100%)',
    orbs: [
      { color: 'rgba(232, 120, 95, 0.88)', x: '18%', y: '14%', size: '620px' },
      { color: 'rgba(242, 161, 132, 0.84)', x: '82%', y: '25%', size: '580px' },
      { color: 'rgba(253, 232, 220, 0.92)', x: '50%', y: '88%', size: '640px' },
    ],
  },

  // ── 19:00 — periwinkle dusk ──
  {
    hour: 19,
    timeLabel: '07:00 PM',
    name: 'Dusk Periwinkle Sky',
    period: 'Evening',
    icon: 'Moon',
    base: '#6f74d8',
    colors: ['#6f74d8', '#9a93e8', '#c3b6f0', '#f2ecfd'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #6f74d8 0%, transparent 62%), radial-gradient(ellipse at 85% 25%, #9a93e8 0%, transparent 58%), radial-gradient(ellipse at 50% 85%, #f2ecfd 0%, transparent 60%), linear-gradient(135deg, #787de0 0%, #a89ff0 62%, #ddd6fa 100%)',
    orbs: [
      { color: 'rgba(111, 116, 216, 0.88)', x: '15%', y: '15%', size: '620px' },
      { color: 'rgba(154, 147, 232, 0.82)', x: '85%', y: '25%', size: '580px' },
      { color: 'rgba(242, 236, 253, 0.94)', x: '50%', y: '85%', size: '640px' },
    ],
  },

  // ── 20:00 — indigo + cyan twilight ──
  {
    hour: 20,
    timeLabel: '08:00 PM',
    name: 'Twilight Cyan & Periwinkle',
    period: 'Evening',
    icon: 'Moon',
    base: '#4a5fc8',
    colors: ['#4a5fc8', '#4fb8d8', '#a8c8f0', '#e8f0fb'],
    gradient: 'radial-gradient(ellipse at 18% 15%, #4a5fc8 0%, transparent 62%), radial-gradient(ellipse at 82% 25%, #4fb8d8 0%, transparent 58%), radial-gradient(ellipse at 50% 85%, #e8f0fb 0%, transparent 60%), linear-gradient(135deg, #556ad0 0%, #58c2dc 58%, #cfe4f5 100%)',
    orbs: [
      { color: 'rgba(74, 95, 200, 0.88)', x: '18%', y: '15%', size: '620px' },
      { color: 'rgba(79, 184, 216, 0.84)', x: '82%', y: '25%', size: '580px' },
      { color: 'rgba(232, 240, 251, 0.92)', x: '50%', y: '85%', size: '640px' },
    ],
  },

  // ── 21:00 — indigo glow ──
  {
    hour: 21,
    timeLabel: '09:00 PM',
    name: 'Evening Indigo Glow',
    period: 'Night',
    icon: 'Moon',
    base: '#3f4fb8',
    colors: ['#3f4fb8', '#5f6fd0', '#9a9ce0', '#dcd8f5'],
    gradient: 'radial-gradient(ellipse at 15% 15%, #3f4fb8 0%, transparent 62%), radial-gradient(ellipse at 85% 20%, #5f6fd0 0%, transparent 58%), radial-gradient(ellipse at 50% 85%, #dcd8f5 0%, transparent 60%), linear-gradient(135deg, #4555c0 0%, #6b78d8 62%, #c3bfee 100%)',
    orbs: [
      { color: 'rgba(63, 79, 184, 0.88)', x: '15%', y: '15%', size: '620px' },
      { color: 'rgba(95, 111, 208, 0.84)', x: '85%', y: '20%', size: '580px' },
      { color: 'rgba(220, 216, 245, 0.92)', x: '50%', y: '85%', size: '640px' },
    ],
  },

  // ── 22:00 — deep navy starlight vignette ──
  {
    hour: 22,
    timeLabel: '10:00 PM',
    name: 'Nocturne Starlight Vignette',
    period: 'Night',
    icon: 'Moon',
    base: '#1f3f7a',
    colors: ['#1f3f7a', '#4a7fc0', '#cfe0f5', '#ffffff'],
    gradient: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #cfe0f5 26%, #4a7fc0 62%, #1f3f7a 100%)',
    orbs: [
      { color: 'rgba(255, 255, 255, 0.94)', x: '50%', y: '50%', size: '540px' },
      { color: 'rgba(74, 127, 192, 0.86)', x: '86%', y: '18%', size: '620px' },
      { color: 'rgba(31, 63, 122, 0.88)', x: '14%', y: '80%', size: '600px' },
    ],
  },

  // ── 23:00 — deep indigo / violet ──
  {
    hour: 23,
    timeLabel: '11:00 PM',
    name: 'Late Night Celestial',
    period: 'Night',
    icon: 'Moon',
    base: '#31418f',
    colors: ['#31418f', '#5b52b8', '#9a8fd8', '#e6e2f7'],
    gradient: 'radial-gradient(ellipse at 20% 15%, #31418f 0%, transparent 62%), radial-gradient(ellipse at 80% 22%, #5b52b8 0%, transparent 58%), radial-gradient(ellipse at 50% 88%, #e6e2f7 0%, transparent 60%), linear-gradient(135deg, #37479a 0%, #5f55bd 62%, #b9b3e0 100%)',
    orbs: [
      { color: 'rgba(49, 65, 143, 0.88)', x: '20%', y: '15%', size: '620px' },
      { color: 'rgba(91, 82, 184, 0.84)', x: '80%', y: '22%', size: '580px' },
      { color: 'rgba(230, 226, 247, 0.92)', x: '50%', y: '88%', size: '640px' },
    ],
  },
];

/**
 * Get the gradient for the current US Eastern hour (the app's market clock)
 */
export function getCurrentHourGradient() {
  return HOURLY_APPLE_GRADIENTS[getUSEasternHour()] || HOURLY_APPLE_GRADIENTS[12];
}

/**
 * Get gradient preset for a specific hour (0-23)
 */
export function getHourlyGradient(hour) {
  const safeHour = ((hour % 24) + 24) % 24;
  return HOURLY_APPLE_GRADIENTS[safeHour];
}
