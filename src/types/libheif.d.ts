declare module 'libheif-js/libheif-wasm/libheif-bundle.mjs' {
  export interface HeifDisplayData {
    data: Uint8ClampedArray;
    width: number;
    height: number;
  }

  export interface HeifImage {
    get_width(): number;
    get_height(): number;
    is_primary(): boolean;
    has_alpha_channel(): boolean;
    display(
      target: { data: Uint8ClampedArray; width: number; height: number },
      callback: (data: HeifDisplayData | null) => void,
    ): void;
  }

  export class HeifDecoder {
    decode(data: Uint8Array | ArrayBuffer): HeifImage[];
  }

  export interface LibHeif {
    HeifDecoder: typeof HeifDecoder;
  }

  const factory: (options?: Record<string, unknown>) => Promise<LibHeif>;
  export default factory;
}
