import { papers } from './papers';
import type { Finish, JobStatus, PaperId } from '../data/schema';

export const statusText = {
  sending: 'Sending',
  printing: 'Printing',
  completed: 'Printed',
  canceled: 'Canceled',
  failed: 'Failed',
  unknown: 'Check the printer',
} satisfies Record<JobStatus, string>;

/** Not ended yet: it is followed, and can still be stopped. */
export const isGoing = ({ status }: { status: JobStatus }): boolean =>
  status === 'sending' || status === 'printing';

export const finishText = {
  borderless: 'Borderless',
  border: 'White border',
} satisfies Record<Finish, string>;

/** "Postcard, 100 × 148 mm · 4 photos · 2 copies · Borderless" */
export const orderText = (order: {
  paper: PaperId;
  photos: number;
  copies: number;
  finish: Finish;
}): string =>
  [
    papers[order.paper].label,
    ...(order.photos > 1 ? [`${order.photos} photos`] : []),
    order.copies === 1 ? '1 copy' : `${order.copies} copies`,
    finishText[order.finish],
  ].join(' · ');
