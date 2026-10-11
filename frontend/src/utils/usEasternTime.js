/**
 * US Eastern (America/New_York) clock helpers.
 *
 * The app is a US market tool, so every time-dependent surface — the market
 * calendar, trading sessions and the hourly wallpaper cycle — is anchored to
 * US Eastern time rather than the viewer's local machine clock.
 */

export function getUSEasternTime() {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(new Date());
    const val = {};
    parts.forEach((p) => {
      val[p.type] = p.value;
    });
    // Intl reports midnight as hour 24 in some runtimes
    const hour = parseInt(val.hour, 10) % 24;
    const minute = parseInt(val.minute, 10);
    const second = parseInt(val.second, 10) || 0;
    const dateStr = `${val.year}-${val.month}-${val.day}`;
    return { hour, minute, second, dateStr };
  } catch (e) {
    // Robust fallback: UTC-4 for Washington, DC (EDT)
    const now = new Date();
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const dcDate = new Date(utcMs - 4 * 3600000);
    const year = dcDate.getFullYear();
    const month = String(dcDate.getMonth() + 1).padStart(2, '0');
    const day = String(dcDate.getDate()).padStart(2, '0');
    return {
      hour: dcDate.getHours(),
      minute: dcDate.getMinutes(),
      second: dcDate.getSeconds(),
      dateStr: `${year}-${month}-${day}`,
    };
  }
}

/**
 * Current US Eastern hour (0-23).
 */
export function getUSEasternHour() {
  return getUSEasternTime().hour;
}
