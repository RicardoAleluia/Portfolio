import { profile } from '../content';

export const lisbonHour = () =>
  Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: profile.timeZone, hour: 'numeric', hourCycle: 'h23' }).format(new Date())
  );

export const lisbonClock = () =>
  new Intl.DateTimeFormat('pt-PT', { timeZone: profile.timeZone, hour: '2-digit', minute: '2-digit' }).format(
    new Date()
  );
