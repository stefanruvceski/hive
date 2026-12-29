import { decodeResponse, type IppAttributes } from '@/lib/ipp/message';
import { cp1500PrinterAnswer } from '@/lib/ipp/testing/cp1500-answer';

import {
  cancelRequest,
  findJob,
  jobRequest,
  jobsRequest,
  printRequest,
  readIdentity,
  readJobProgress,
  readPrinterStatus,
  statusRequest,
} from './selphy';

const uri = 'ipp://192.168.1.20:631/ipp/print';
const sent = (request: Uint8Array) => decodeResponse(request).attributes;

describe('readPrinterStatus', () => {
  it('reads a real CP1500 that is ready, with postcard paper', () => {
    expect(readPrinterStatus(decodeResponse(cp1500PrinterAnswer()).attributes)).toEqual({
      state: 'ready',
      problem: null,
      paper: 'postcard',
    });
  });

  it.each([
    ['media-jam-error', 'paper-jam'],
    ['media-empty-error', 'no-paper'],
    ['media-needed', 'no-paper'],
    ['input-tray-missing', 'no-cassette'],
    ['marker-supply-empty-error', 'no-ribbon'],
    ['marker-supply-missing-error', 'no-ribbon'],
    ['cover-open', 'cover-open'],
    ['something-new-error', 'other'],
  ])('says why it stopped: %s', (reason, problem) => {
    const attributes: IppAttributes = {
      'printer-state': [5],
      'printer-state-reasons': [reason],
    };

    expect(readPrinterStatus(attributes)).toEqual({ state: 'stopped', problem, paper: null });
  });

  it.each(['marker-supply-low-warning', 'media-low-report', 'something-new'])(
    'still prints when it only mentions %s',
    (reason) => {
      const attributes = { 'printer-state': [3], 'printer-state-reasons': [reason] };

      expect(readPrinterStatus(attributes)).toMatchObject({ state: 'ready', problem: null });
    },
  );

  it('does not call a printer ready when it says nothing it knows', () => {
    expect(readPrinterStatus({})).toEqual({ state: 'stopped', problem: 'other', paper: null });
  });
});

describe('readIdentity', () => {
  it('knows a CP1500 and turns every other printer down', () => {
    const selphy: IppAttributes = {
      'printer-make-and-model': ['Canon SELPHY CP1500 HTTP'],
      'printer-info': ['Kitchen'],
      'printer-uuid': ['urn:uuid:1'],
    };

    expect(readIdentity(selphy)).toEqual({ name: 'Kitchen', uuid: 'urn:uuid:1' });
    expect(readIdentity({ 'printer-make-and-model': ['Office LaserJet'] })).toBeNull();
    expect(readIdentity({})).toBeNull();
  });
});

describe('readJobProgress', () => {
  it.each([
    [3, 'printing'],
    [5, 'printing'],
    [6, 'printing'],
    [7, 'canceled'],
    [8, 'failed'],
    [9, 'completed'],
    [undefined, 'unknown'],
  ])('job-state %s is %s', (state, progress) => {
    const attributes: IppAttributes = { 'job-name': ['mine'] };
    if (state !== undefined) attributes['job-state'] = [state];

    expect(readJobProgress(attributes, 'mine')).toBe(progress);
  });

  it('does not take the news of another job for its own', () => {
    const other: IppAttributes = { 'job-name': ['other'], 'job-state': [9] };

    expect(readJobProgress(other, 'mine')).toBe('unknown');
  });
});

describe('findJob', () => {
  it('finds a print by its name, whatever its number', () => {
    const jobs: IppAttributes[] = [
      { 'job-id': [1], 'job-name': ['other'], 'job-state': [5] },
      { 'job-id': [2], 'job-name': ['mine'], 'job-state': [9] },
      { 'job-id': [3], 'job-state': [9] },
    ];

    expect(findJob(jobs, 'mine')).toEqual({ number: 2, status: 'completed' });
    expect(findJob(jobs, 'gone')).toBeNull();
  });
});

describe('requests', () => {
  it('asks for the names in the list: without that a printer gives only numbers', () => {
    const request = jobsRequest(uri, 'completed');

    expect([request[2], request[3]]).toEqual([0x00, 0x0a]);
    expect(sent(request)).toMatchObject({
      'printer-uri': [uri],
      'requested-attributes': ['job-id', 'job-name', 'job-state'],
      'which-jobs': ['completed'],
    });
  });

  it('asks for a borderless print by leaving no margins', () => {
    const photo = Uint8Array.of(0xff, 0xd8);
    const request = printRequest(uri, {
      id: 'mine',
      paper: 'postcard',
      copies: 1,
      finish: 'borderless',
      photo,
    });

    expect(sent(request)).toMatchObject({
      'printer-uri': [uri],
      'job-name': ['mine'],
      'document-format': ['image/jpeg'],
      copies: [1],
      'media-col': [
        {
          'media-top-margin': [0],
          'media-bottom-margin': [0],
          'media-left-margin': [0],
          'media-right-margin': [0],
        },
      ],
    });
    expect(request.slice(-2)).toEqual(photo);
  });

  it.each([
    ['postcard', 370],
    ['l', 340],
    ['card', 640],
  ] as const)("asks for the printer's own white border on %s", (paper, top) => {
    const photo = new Uint8Array(1);
    const request = printRequest(uri, { id: 'a', paper, copies: 3, finish: 'border', photo });

    expect(sent(request)).toMatchObject({
      copies: [3],
      'media-col': [{ 'media-top-margin': [top], 'media-left-margin': [250] }],
    });
  });

  it('names the job by printer and number: the CP1500 refuses job-uri', () => {
    for (const request of [jobRequest(uri, 4), cancelRequest(uri, 4)]) {
      expect(sent(request)).toMatchObject({ 'printer-uri': [uri], 'job-id': [4] });
      expect(sent(request)).not.toHaveProperty('job-uri');
    }
  });

  it('asks for the state without the slow list of every paper', () => {
    expect(sent(statusRequest(uri))['requested-attributes']).toEqual([
      'printer-state',
      'printer-state-reasons',
      'media-ready',
    ]);
  });
});
