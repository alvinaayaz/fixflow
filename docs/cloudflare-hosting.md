# Cloudflare Workers hosting

This project uses the OpenNext Cloudflare adapter to run the existing Next.js 15 App Router application on Cloudflare Workers. The adapter and Wrangler CLI are pinned in the build commands; the core application's npm lockfile remains unchanged.

## Cost boundary

Cloudflare documents a Workers Free plan with 100,000 requests per day and a 10 ms CPU-time limit per invocation. The Workers Paid plan has a $5/month minimum. Keep the account on Free; do not enable a paid usage model or add a payment method. Free-plan limits are hard limits, and requests can fail after a limit is reached. Check current pricing and limits before launch.

## Build and preview

Node.js 22 is required by this repository.

```bash
npm ci
npm install --no-save --package-lock=false @opennextjs/cloudflare@1.20.20 wrangler@4.173.1
npm run cf:build
npm run cf:preview
```

The preview command runs the generated Worker locally in Wrangler. Standard Next.js development and production build commands remain available.

## Deploy

1. Create or use a Cloudflare account and keep Workers on the Free plan.
2. Connect the GitHub repository to Cloudflare Workers Builds and select the `work/cloudflare-hosting` branch for a preview deployment.
3. Set the build command to:

   `npm ci && npm install --no-save --package-lock=false @opennextjs/cloudflare@1.20.20 wrangler@4.173.1 && npm run cf:build`

4. Use `npm run cf:deploy` as the deploy command after the build has passed.
5. Add these Supabase public settings as encrypted Worker variables/secrets, using values from the dedicated FIXFLOW Supabase project:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
6. Set the Supabase Auth Site URL to the deployed `workers.dev` origin and add the exact `/auth/callback` URL to the allowed redirect URLs.
7. Verify signup, email verification, login, explicit cloud save, import, and delete with two separate test accounts before inviting users.

Do not add a Supabase service-role key to the Worker. The application uses the authenticated user's session and owner-scoped RLS. Signing in and selecting a CSV must not upload data; cloud storage remains an explicit separate action.

## Release status

This configuration is not a deployment. No Cloudflare account has been connected, no Worker has been published, and no user data has been uploaded. A successful adapter build and live authentication/data-isolation tests are required before FIXFLOW can be called publicly usable.
