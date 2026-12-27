export type ResultAction = Readonly<{
  label: string;
  kind: 'scan' | 'copy' | 'open' | 'close';
  filled?: boolean;
  onSelect: () => void;
}>;

export type SecurityReviewPresentation = Readonly<{
  summary: string;
  resolvedDestination?: string;
  warnings: readonly string[];
  copyNotice?: string;
  disclaimer: string;
}>;

export type ResultPresentation = Readonly<{
  title: string;
  subtitle: string;
  value: string;
  review?: SecurityReviewPresentation;
  destination?: URL;
  expanded?: boolean;
  confirm?: boolean;
  hostname?: Readonly<{ ascii: string; unicode: string }>;
  isWarning: boolean;
  diagnostics?: Readonly<{
    summary: string;
    previewUrl?: string;
    previewAlt: string;
  }>;
  summary?: readonly SummaryFieldPresentation[];
  actions: readonly ResultAction[];
}>;

export type SummaryFieldPresentation = Readonly<{
  label: string;
  value: string;
  sensitive?: Readonly<{
    hiddenLabel: string;
    revealLabel: string;
    hideLabel: string;
    copyLabel: string;
    onCopy: () => void;
  }>;
}>;
