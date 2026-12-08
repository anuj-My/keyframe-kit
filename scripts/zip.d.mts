// Types for zip.mjs, so the TypeScript tests can import it.
export declare function crc32(buf: Uint8Array): number;
export interface ZipOptions {
  isExecutable?: (path: string) => boolean;
  include?: (path: string) => boolean;
  date?: Date;
}
export declare const RELEASE_OPTIONS: Required<Pick<ZipOptions, "isExecutable" | "include">>;
export declare function zipDirectory(dir: string, opts?: ZipOptions): Buffer;
