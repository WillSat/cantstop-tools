declare module 'culori' {
  export interface Color {
    mode: string;
    alpha?: number;
    [key: string]: unknown;
  }

  export function parse(color: string): Color | undefined;
  export function formatHex(color: Color | undefined): string | undefined;
  export function converter(mode: string): (color: Color) => any;
}
