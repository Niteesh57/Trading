import { useSyncExternalStore } from 'react';
import { getUSEasternTime } from '@/utils/usEasternTime';

/*
 * One shared US Eastern clock. It ticks on minute boundaries (never more than once per
 * minute) and only while something is subscribed. Components subscribe to the slice they
 * need, so the date subscriber re-renders once a day and the time subscribers once a minute.
 */
let current = getUSEasternTime();
const listeners = new Set();
let timeoutId = null;
let intervalId = null;

function tick() {
  const next = getUSEasternTime();
  if (next.minute !== current.minute || next.hour !== current.hour || next.dateStr !== current.dateStr) {
    current = next;
    listeners.forEach((l) => l());
  }
}

function start() {
  tick();
  const msToNextMinute = (60 - new Date().getSeconds()) * 1000 + 50;
  timeoutId = setTimeout(() => {
    tick();
    intervalId = setInterval(tick, 60000);
  }, msToNextMinute);
}

function stop() {
  clearTimeout(timeoutId);
  clearInterval(intervalId);
  timeoutId = null;
  intervalId = null;
}

function subscribe(listener) {
  listeners.add(listener);
  if (listeners.size === 1) start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
}

const getClock = () => current;
const getDate = () => current.dateStr;

/** { hour, minute, second, dateStr } in US Eastern; updates once per minute. */
export function useEasternClock() {
  return useSyncExternalStore(subscribe, getClock);
}

/** Current US Eastern date string (YYYY-MM-DD); updates only when the date changes. */
export function useEasternDate() {
  return useSyncExternalStore(subscribe, getDate);
}
