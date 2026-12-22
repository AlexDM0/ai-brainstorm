const LINK_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:', 'mailto:']);
const IMAGE_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:']);
const IMAGE_DATA = /^\s*data:image\//i;

/** An address without a protocol takes the one of the page, as it does in the browser. */
const PAGE_ADDRESS = 'https://board.invalid/';

/** The URL parser reads the protocol, since it drops the tabs and line breaks that a browser also drops. */
function protocolOf(address: string): string | null {
  return URL.canParse(address, PAGE_ADDRESS) ? new URL(address, PAGE_ADDRESS).protocol : null;
}

function isSafeLink(address: string): boolean {
  return LINK_PROTOCOLS.has(protocolOf(address) ?? '');
}

function isSafeImage(address: string): boolean {
  return IMAGE_PROTOCOLS.has(protocolOf(address) ?? '') || IMAGE_DATA.test(address);
}

/** Which addresses from outside may be opened or loaded: only those that cannot run a script. */
export const AddressUtil = { isSafeLink, isSafeImage } as const;
