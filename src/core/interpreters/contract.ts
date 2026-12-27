export type ResultFieldLabel =
  | 'networkName' | 'security' | 'hiddenNetwork' | 'credentials'
  | 'name' | 'organization' | 'email' | 'phone'
  | 'event' | 'starts' | 'ends' | 'location'
  | 'latitude' | 'longitude' | 'altitude' | 'place';

export type ResultField = Readonly<{
  label: ResultFieldLabel;
  value: string | boolean;
  sensitive?: boolean;
}>;

export type Destination = Readonly<{
  kind: 'url' | 'email' | 'phone';
  openUrl: string;
  fields?: never;
}>;

type Interpretation =
  | Destination
  | Readonly<{ kind: 'wifi' | 'contact' | 'calendar' | 'geo'; fields: readonly ResultField[]; openUrl?: never }>
  | Readonly<{ kind: 'text'; fields?: never; openUrl?: never }>;

export type InterpretedResult = Readonly<Interpretation & { value: string }>;
export type ResultKind = InterpretedResult['kind'];

export interface ResultInterpreter {
  readonly id: string;
  interpret(payload: string): Interpretation | null;
}
