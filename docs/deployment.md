# Deployment to Azure

The app runs as one Azure Static Web App (Free plan) with a managed TypeScript API and a storage account.
Run these steps once with the Azure CLI, signed in to the subscription you want to use.

```bash
az group create --name rg-maaltijdplanner --location westeurope

# Web push keys; keep the private key out of the repository.
npx web-push generate-vapid-keys

JOB_SECRET=$(openssl rand -hex 32)

az deployment group create \
  --resource-group rg-maaltijdplanner \
  --template-file infra/main.bicep \
  --parameters memberEmails='jeroen=<sign-in name>,femke=<sign-in name>' \
               vapidPublicKey='<public key>' vapidPrivateKey='<private key>' \
               vapidSubject='mailto:<address>' jobSecret="$JOB_SECRET"

# Deployment token for GitHub Actions
az staticwebapp secrets list --name swa-maaltijdplanner --query properties.apiKey --output tsv
```

Then, in the GitHub repository settings under "Secrets and variables > Actions":

| Kind | Name | Value |
|---|---|---|
| Secret | `AZURE_STATIC_WEB_APPS_API_TOKEN` | the deployment token |
| Secret | `JOB_SECRET` | the value of `$JOB_SECRET` |
| Variable | `APP_URL` | the `appUrl` output of the deployment |
| Variable | `DEPLOY_ENABLED` | `true` |

Every push to `main` then deploys. The "Daily reminder" workflow calls the reminder endpoint once a day.

## Sign-in

`<sign-in name>` is the name Entra ID reports for the account, usually the e-mail address used to sign in.
Any Microsoft account can pass the sign-in page on the Free plan, but the API only answers the two
accounts listed in `MEMBER_EMAILS`. Restricting sign-in to one tenant requires the Standard plan and a
custom `aad` provider in `staticwebapp.config.json`.

## Phones

Open the app URL, sign in, and add it to the home screen. On iPhone push notifications only work for
apps added to the home screen. Then tap "Meldingen" once on each phone.
