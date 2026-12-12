# Releasing QR Snip

## Continuous integration

[CI](../.github/workflows/ci.yml) runs on pull requests, pushes to `main` and manual dispatch. Both Linux and Windows run `pnpm check:full`. Linux also audits runtime dependencies, packages the tested builds and inspects all three archives. Failed browser tests retain synthetic traces for seven days. Inspected packages expire after 14 days.

[Shared setup](../.github/actions/setup/action.yml) reads Node from `.node-version` and pnpm from `packageManager` in `package.json`. Keep `engines` in sync when updating either version. The lockfile must install unchanged.

## Prepare a release

1. Update the version in `package.json`. Add a dated section and release link in [CHANGELOG.md](../CHANGELOG.md).
2. Stage new source files before packaging. The Firefox source archive uses `git ls-files`. Verify a clean checkout of the release commit with the commands below.
3. Review the [browser and accessibility checks](QA.md), [security checklist](SECURITY.md) and store listing. Record any untested environments in the release review.
4. Push to `main` and check both CI results. Tag the verified commit with the exact package version.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium firefox
pnpm release:verify
```

```sh
version=$(node -p "require('./package.json').version")
git tag -a "v$version" -m "QR Snip v$version"
git push origin "refs/tags/v$version"
```

## Review and publish

The [tag workflow](../.github/workflows/release.yml) verifies the source and creates a draft GitHub release. Review the installation instructions, source commit and package version. GitHub does not support signed artifact attestations in a private personal repository. The workflow records that limitation in the release notes. On public or organization-owned repositories, both provenance and SBOM attestations must succeed. Download its two runtime ZIPs and `SHA256SUMS.txt`, then run `sha256sum --check SHA256SUMS.txt` from that directory. Publish verified `v0.x` drafts as prereleases.

The 90-day Actions artifact also contains the Firefox review source, SBOM and release notes. Keep these out of the release downloads. If a release is faulty, document the issue and ship a new patch version. Keep published tags immutable.

## Browser stores

Store submission is opt-in. When `ENABLE_STORE_SUBMISSIONS` is `true`, the tag workflow requests each environment independently after creating the draft. Each job inspects the retained packages again before using its environment secrets. Configure required reviewers before enabling submission.

| Environment | Secrets |
| --- | --- |
| `chrome-web-store` | `CHROME_EXTENSION_ID`, `CHROME_CLIENT_ID`, `CHROME_CLIENT_SECRET`, `CHROME_REFRESH_TOKEN` |
| `edge-add-ons` | `EDGE_PRODUCT_ID`, `EDGE_CLIENT_ID`, `EDGE_API_KEY` |
| `firefox-amo` | `FIREFOX_EXTENSION_ID`, `FIREFOX_JWT_ISSUER`, `FIREFOX_JWT_SECRET` |

Use the Chromium package for Chrome and Edge. Firefox review needs the Firefox package and corresponding source. Confirm store approval and test signed packages before announcing store availability.
