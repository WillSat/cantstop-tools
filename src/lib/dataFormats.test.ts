import { describe, expect, it } from 'vitest';
import { convertData, type DataFormat } from './dataFormats';

function output(source: string, from: DataFormat, to: DataFormat) {
  const result = convertData(source, from, to);
  if (!result.ok) throw new Error(result.error.en);
  return result.output;
}

describe('data fidelity', () => {
  it('preserves signed integers and numeric-looking strings through YAML and JSON', () => {
    const json = '{"id":9007199254740993,"nested":[-9223372036854775808,"9007199254740993",1.25]}';
    const yaml = output(json, 'json', 'yaml');
    expect(output(yaml, 'yaml', 'json').replace(/\s/g, '')).toBe(json);
    expect(output(json, 'json', 'properties')).toContain('nested.0=-9223372036854775808');
    expect(output(json, 'json', 'csv')).toContain('9007199254740993,"[-9223372036854775808,');
    expect(output(yaml, 'yaml', 'csv')).toBe(output(json, 'json', 'csv'));
  });

  it.each(['{"a.b":1,"a":{"b":2}}', '{"a":{"b":{}},"a.b":[]}', '{"a":[1],"a.0":2}'])(
    'rejects ambiguous flat keys in %s',
    (json) => {
      const result = convertData(json, 'json', 'properties');
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.zh).toContain('重复');
    },
  );

  it('handles literal object keys and duplicate escaped Properties keys', () => {
    const props = '__proto__=value\nconstructor=ok\n';
    expect(output(output(props, 'properties', 'json'), 'json', 'properties')).toBe(props);
    expect(convertData('ab=1\na\\u0062=2', 'properties', 'json').ok).toBe(false);
  });

  it('keeps CSV values as strings on conversion to JSON', () => {
    expect(JSON.parse(output('id,code\n9007199254740993,001', 'csv', 'json'))).toEqual([
      { id: '9007199254740993', code: '001' },
    ]);
  });
});
