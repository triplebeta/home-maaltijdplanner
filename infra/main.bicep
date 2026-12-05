// Azure resources for the meal planner: a Static Web App (web + managed API) and a storage account for its state.
@description('Azure region for all resources.')
param location string = 'westeurope'

@description('Name of the Static Web App.')
param appName string = 'swa-maaltijdplanner'

@description('Globally unique storage account name (3-24 lowercase letters and digits).')
param storageAccountName string = 'stmaaltijd${uniqueString(resourceGroup().id)}'

@description('Household members as "jeroen=<sign-in name>,femke=<sign-in name>".')
param memberEmails string

@description('Web push VAPID public key.')
param vapidPublicKey string

@secure()
@description('Web push VAPID private key.')
param vapidPrivateKey string

@description('Contact for the push services, for example mailto:someone@example.org.')
param vapidSubject string

@secure()
@description('Shared secret for the scheduled reminder endpoint.')
param jobSecret string

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageAccountName
  location: location
  sku: { name: 'Standard_LRS' }
  kind: 'StorageV2'
  properties: {
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

resource app 'Microsoft.Web/staticSites@2023-12-01' = {
  name: appName
  location: location
  sku: { name: 'Free', tier: 'Free' }
  properties: {}
}

resource appSettings 'Microsoft.Web/staticSites/config@2023-12-01' = {
  parent: app
  name: 'appsettings'
  properties: {
    PLANNER_STORAGE_CONNECTION_STRING: 'DefaultEndpointsProtocol=https;AccountName=${storage.name};AccountKey=${storage.listKeys().keys[0].value};EndpointSuffix=${environment().suffixes.storage}'
    MEMBER_EMAILS: memberEmails
    VAPID_PUBLIC_KEY: vapidPublicKey
    VAPID_PRIVATE_KEY: vapidPrivateKey
    VAPID_SUBJECT: vapidSubject
    JOB_SECRET: jobSecret
  }
}

output appUrl string = 'https://${app.properties.defaultHostname}'
output appName string = app.name
