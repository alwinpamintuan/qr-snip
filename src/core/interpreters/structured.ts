import type { ResultField, ResultInterpreter } from './contract';

function summaryInterpreter(
  kind: 'contact' | 'calendar' | 'geo',
  parse: (payload: string) => readonly ResultField[] | null,
): ResultInterpreter {
  return {
    id: kind,
    interpret(value) {
      const fields = parse(value);
      return fields && { kind, fields };
    },
  };
}

export const vcardInterpreter = summaryInterpreter('contact', parseVcard);
export const calendarInterpreter = summaryInterpreter('calendar', parseCalendar);
export const geoInterpreter = summaryInterpreter('geo', parseGeo);

function parseVcard(payload: string): readonly ResultField[] | null {
  if (!/^BEGIN:VCARD\b/i.test(payload)) return null;
  const lines = contentLines(payload);
  if (!hasEnvelope(lines, 'VCARD')) return null;
  const name = firstValue(lines, ['FN', 'N']);
  if (!name) return null;
  return compactFields([
    { label: 'name', value: name },
    { label: 'organization', value: firstValue(lines, ['ORG']) },
    { label: 'email', value: firstValue(lines, ['EMAIL']) },
    { label: 'phone', value: firstValue(lines, ['TEL']) },
  ]);
}

function parseCalendar(payload: string): readonly ResultField[] | null {
  if (!/^BEGIN:VEVENT\b/im.test(payload)) return null;
  const lines = contentLines(payload);
  const eventStart = lines.findIndex((line) => line.toUpperCase() === 'BEGIN:VEVENT');
  const eventEnd = lines.findIndex((line, index) => index > eventStart && line.toUpperCase() === 'END:VEVENT');
  if (eventStart < 0 || eventEnd < 0) return null;
  const eventLines = lines.slice(eventStart + 1, eventEnd);
  const starts = firstValue(eventLines, ['DTSTART']);
  if (!starts) return null;
  return compactFields([
    { label: 'event', value: firstValue(eventLines, ['SUMMARY']) },
    { label: 'starts', value: starts },
    { label: 'ends', value: firstValue(eventLines, ['DTEND']) },
    { label: 'location', value: firstValue(eventLines, ['LOCATION']) },
  ]);
}

function parseGeo(payload: string): readonly ResultField[] | null {
  const match = /^geo:([^?]+)(?:\?(.*))?$/iu.exec(payload);
  if (!match) return null;
  const coordinates = (match[1] ?? '').split(',');
  if (coordinates.length < 2 || coordinates.length > 3) return null;
  if (!coordinates.every((part) => /^-?\d+(?:\.\d+)?$/.test(part))) return null;
  const latitude = Number(coordinates[0]);
  const longitude = Number(coordinates[1]);
  const altitude = coordinates[2] === undefined ? undefined : Number(coordinates[2]);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
    || !Number.isFinite(longitude) || longitude < -180 || longitude > 180
    || altitude !== undefined && !Number.isFinite(altitude)) return null;
  const query = new URLSearchParams(match[2] ?? '');
  return compactFields([
    { label: 'latitude', value: String(latitude) },
    { label: 'longitude', value: String(longitude) },
    { label: 'altitude', value: altitude === undefined ? '' : String(altitude) },
    { label: 'place', value: query.get('q') ?? '' },
  ]);
}

function contentLines(payload: string): readonly string[] {
  const unfolded: string[] = [];
  for (const line of payload.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^[ \t]/.test(line) && unfolded.length > 0) unfolded[unfolded.length - 1] += line.slice(1);
    else unfolded.push(line);
  }
  return unfolded.map((line) => line.trimEnd());
}

function hasEnvelope(lines: readonly string[], name: string): boolean {
  return lines[0]?.toUpperCase() === `BEGIN:${name}` && lines.at(-1)?.toUpperCase() === `END:${name}`;
}

function firstValue(lines: readonly string[], names: readonly string[]): string {
  for (const line of lines) {
    const separator = line.indexOf(':');
    if (separator < 0) continue;
    const property = line.slice(0, separator).split(';')[0]?.toUpperCase();
    if (property && names.includes(property)) return unescapeContentValue(line.slice(separator + 1));
  }
  return '';
}

function unescapeContentValue(value: string): string {
  return value.replace(/\\[nN]/g, '\n').replace(/\\([,;\\])/g, '$1');
}

function compactFields(fields: readonly { label: ResultField['label']; value: string }[]): readonly ResultField[] {
  return fields.filter((field) => field.value.length > 0);
}
