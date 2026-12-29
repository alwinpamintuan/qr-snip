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

## Publish the product site

Publish the reviewed draft on GitHub to refresh [QR Snip](https://alwinpamintuan.github.io/qr-snip/). The [Pages workflow](../.github/workflows/pages.yml) runs on publication, including prereleases. Creating a tag or saving a draft leaves the live site unchanged. For a retry or a site-only update, run **Publish QR Snip site** manually from `main`.

The workflow picks the most recently published release by publication time. It reads the latest three sets of public notes, verifies both browser ZIPs against the release's `SHA256SUMS.txt` and tests the packaged site in Chromium and Firefox. Missing files, a checksum mismatch or a failed test stop deployment. Fix the release assets or publish a corrected release, then check the run and the [live downloads](https://alwinpamintuan.github.io/qr-snip/releases.html).

The HTML templates and packaging scripts live on `main`. The reviewed scanner bundle, stylesheet and images come from `site.js`, `site.css` and `assets/` on [`gh-pages`](https://github.com/alwinpamintuan/qr-snip/tree/gh-pages). Only those frontend files are reused. The workflow always supplies fresh HTML and downloads. To change the demo, review the new static build, update those frontend files together, then dispatch the workflow. Keep source archives and review artifacts out of the public site.

Use **GitHub Actions** as the Pages source and allow `main` and version tags in the `github-pages` deployment environment.

## Browser stores

Store submission is opt-in. When `ENABLE_STORE_SUBMISSIONS` is `true`, the tag workflow requests each environment independently after creating the draft. Each job inspects the retained packages again before using its environment secrets. Configure required reviewers before enabling submission.

| Environment | Secrets |
| --- | --- |
| `chrome-web-store` | `CHROME_EXTENSION_ID`, `CHROME_CLIENT_ID`, `CHROME_CLIENT_SECRET`, `CHROME_REFRESH_TOKEN` |
| `edge-add-ons` | `EDGE_PRODUCT_ID`, `EDGE_CLIENT_ID`, `EDGE_API_KEY` |
| `firefox-amo` | `FIREFOX_EXTENSION_ID`, `FIREFOX_JWT_ISSUER`, `FIREFOX_JWT_SECRET` |

Use the Chromium package for Chrome and Edge. Firefox review needs the Firefox package and corresponding source. Confirm store approval and test signed packages before announcing store availability.
