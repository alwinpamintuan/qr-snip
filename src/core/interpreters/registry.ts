import { MAX_PAYLOAD_LENGTH, normalizePayload, parseDestination, payloadHasUnsafeControls } from '../result';
import type { InterpretedResult, ResultInterpreter } from './contract';
import { calendarInterpreter, geoInterpreter, vcardInterpreter } from './structured';
import { wifiInterpreter } from './wifi';

export const RESULT_INTERPRETERS: readonly ResultInterpreter[] = Object.freeze([
  wifiInterpreter,
  vcardInterpreter,
  calendarInterpreter,
  geoInterpreter,
  { id: 'destination', interpret: parseDestination },
]);

export function interpretResult(value: string, registry = RESULT_INTERPRETERS): InterpretedResult {
  if (value.length <= MAX_PAYLOAD_LENGTH && !payloadHasUnsafeControls(value)) {
    const payload = normalizePayload(value);
    for (const interpreter of registry) {
      const result = interpreter.interpret(payload);
      if (result) return { ...result, value };
    }
  }
  return { kind: 'text', value };
}
