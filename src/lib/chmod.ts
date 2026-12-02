/**
 * POSIX permission helpers for the chmod calculator.
 *
 * A mode is stored as a single number in the range 0–0o7777. Every other
 * representation (octal text, symbolic string, checkbox state) is derived from
 * it, so the UI can never drift out of sync.
 */

export const MODE_MAX = 0o7777;

export type PermissionAction = 'read' | 'write' | 'execute';
export type PermissionSubject = 'owner' | 'group' | 'other';
export type SpecialPermission = 'setuid' | 'setgid' | 'sticky';

export type PermissionSet = Record<PermissionAction, boolean>;

export interface ChmodPermissions {
  owner: PermissionSet;
  group: PermissionSet;
  other: PermissionSet;
  setuid: boolean;
  setgid: boolean;
  sticky: boolean;
}

export const INITIAL_MODE = 0o644;

export const CHMOD_PRESETS: ReadonlyArray<{
  mode: number;
  labelEn: string;
  labelZh: string;
}> = [
  { mode: 0o644, labelEn: 'File', labelZh: '文件' },
  { mode: 0o755, labelEn: 'Directory', labelZh: '目录' },
  { mode: 0o600, labelEn: 'Private', labelZh: '仅所有者' },
  { mode: 0o777, labelEn: 'Public', labelZh: '公开' },
];

const ACTION_BITS: Record<PermissionSubject, Record<PermissionAction, number>> = {
  owner: { read: 0o400, write: 0o200, execute: 0o100 },
  group: { read: 0o040, write: 0o020, execute: 0o010 },
  other: { read: 0o004, write: 0o002, execute: 0o001 },
};

const SPECIAL_MODES: Record<SpecialPermission, number> = {
  setuid: 0o4000,
  setgid: 0o2000,
  sticky: 0o1000,
};

/** True when the string is exactly 3 or 4 octal digits and no larger than 7777. */
export function parseOctalMode(input: string): number | null {
  const trimmed = input.trim();
  if (!/^[0-7]{3,4}$/.test(trimmed)) return null;
  const mode = Number.parseInt(trimmed, 8);
  if (!Number.isInteger(mode) || mode < 0 || mode > MODE_MAX) return null;
  return mode;
}

/** `644`, `755`, `4755` — special bits get a fourth digit. */
export function formatOctalMode(mode: number): string {
  const safe = Number.isInteger(mode) ? Math.min(Math.max(mode, 0), MODE_MAX) : 0;
  return safe.toString(8).padStart((safe & 0o7000) !== 0 ? 4 : 3, '0');
}

export function modeToPermissions(mode: number): ChmodPermissions {
  const read = (bit: number) => (mode & bit) !== 0;
  return {
    owner: {
      read: read(ACTION_BITS.owner.read),
      write: read(ACTION_BITS.owner.write),
      execute: read(ACTION_BITS.owner.execute),
    },
    group: {
      read: read(ACTION_BITS.group.read),
      write: read(ACTION_BITS.group.write),
      execute: read(ACTION_BITS.group.execute),
    },
    other: {
      read: read(ACTION_BITS.other.read),
      write: read(ACTION_BITS.other.write),
      execute: read(ACTION_BITS.other.execute),
    },
    setuid: read(SPECIAL_MODES.setuid),
    setgid: read(SPECIAL_MODES.setgid),
    sticky: read(SPECIAL_MODES.sticky),
  };
}

export function permissionsToMode(permissions: ChmodPermissions): number {
  let mode = 0;
  (Object.keys(ACTION_BITS) as PermissionSubject[]).forEach((subject) => {
    (Object.keys(ACTION_BITS[subject]) as PermissionAction[]).forEach((action) => {
      if (permissions[subject][action]) mode |= ACTION_BITS[subject][action];
    });
  });
  (Object.keys(SPECIAL_MODES) as SpecialPermission[]).forEach((special) => {
    if (permissions[special]) mode |= SPECIAL_MODES[special];
  });
  return mode;
}

export function setPermissionBit(
  mode: number,
  subject: PermissionSubject,
  action: PermissionAction,
  enabled: boolean,
): number {
  const bit = ACTION_BITS[subject][action];
  return enabled ? mode | bit : mode & ~bit;
}

export function setSpecialBit(mode: number, special: SpecialPermission, enabled: boolean): number {
  const bit = SPECIAL_MODES[special];
  return enabled ? mode | bit : mode & ~bit;
}

export function hasSpecialBits(mode: number): boolean {
  return (mode & 0o7000) !== 0;
}

export function isWorldWritable(mode: number): boolean {
  return (mode & ACTION_BITS.other.write) !== 0;
}

export interface SymbolicCharacter {
  char: string;
  /** setuid / setgid / sticky replacement letter (s, S, t or T). */
  special: boolean;
}

/**
 * `-rwxr-xr-x` as individual characters. Positions whose execute flag has been
 * replaced by a setuid / setgid / sticky marker are flagged so the UI can
 * highlight them.
 */
export function symbolicCharacters(mode: number): SymbolicCharacter[] {
  const permissions = modeToPermissions(mode);
  const result: SymbolicCharacter[] = [{ char: '-', special: false }];

  const subjects: PermissionSubject[] = ['owner', 'group', 'other'];
  const specials: SpecialPermission[] = ['setuid', 'setgid', 'sticky'];

  subjects.forEach((subject, index) => {
    const set = permissions[subject];
    const special = specials[index];
    const specialOn = permissions[special];

    result.push({ char: set.read ? 'r' : '-', special: false });
    result.push({ char: set.write ? 'w' : '-', special: false });
    const marker = specialOn
      ? set.execute
        ? subject === 'other'
          ? 't'
          : 's'
        : subject === 'other'
          ? 'T'
          : 'S'
      : set.execute
        ? 'x'
        : '-';
    result.push({ char: marker, special: specialOn });
  });

  return result;
}

export function formatSymbolicMode(mode: number): string {
  return symbolicCharacters(mode)
    .map(({ char }) => char)
    .join('');
}

/** `chmod 755 file` */
export function formatChmodCommand(mode: number, target = 'file'): string {
  return `chmod ${formatOctalMode(mode)} ${target}`;
}
