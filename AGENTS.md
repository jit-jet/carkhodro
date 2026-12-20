<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Android release workflow — user preference

When asked to build or release a new version of the mobile app, include the
mandatory-update release steps without waiting for a separate reminder:

- Increase `versionCode` in `android/app/build.gradle` above the previous release
  and update `versionName` appropriately.
- Sync native projects and build a signed release APK using the existing
  application ID and production signing key. Never replace the signing key.
- Publish `app-release.apk` and its matching `output-metadata.json` together to
  `android/app/build/outputs/apk/release/` on the web server, using the configured
  deployment workflow and available access. Publish the matching pair atomically.
- Deploy any website changes required by the release. Verify the public
  `/api/native/release` response and `/downloads/android` download match the new
  build. Test older/newer installation behavior on a device when available.
- If building, deployment, or device testing is blocked, clearly report what
  remains. Never claim a release is published based only on a Git push.

Website-only updates do not require a new Android build or version increment.
