# Compatibility roadmap

These are candidates for investigation. See [QA](QA.md) for current coverage.

1. Expand the corpus with styled QR codes, logos, irregular quiet zones, compression and perspective changes. Record exact payload matches and false positives by category.
2. Evaluate additional local decoding strategies against that corpus. Measure worker startup, peak memory, bundle size and cancellation on large captures.
3. Assess demand for Micro QR, rMQR and other barcode formats separately. Each format needs positive and negative tests and a clear result preview.

Keep the existing QR workflow and resource limits intact. New support claims need reproducible fixtures, license review and cross-browser validation.
