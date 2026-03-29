Get-ChildItem -Path "C:\Users\syrov\Projects\Peximonster\PeximonsterFull\Peximonster\Peximonster2\public\data\cards\living_places\" | ForEach-Object {
  $filename = $_.Name
  Write-Output ($filename -replace "_", " " | -replace ".jpg", " " )
}


Get-ChildItem -Path "C:\Users\syrov\Projects\Peximonster\PeximonsterFull\Peximonster\Peximonster2\public\data\cards\living_places\" -File | ForEach-Object {
    # Get filename without extension and replace underscores with spaces
    #$_.BaseName -replace '_', ' '
    $_.BaseName
}

# Get the path to the folder you want to search
$path = "C:\Path\To\Folder"
# Use the `Get-ChildItem` cmdlet to get an array of file objects
$fileObjects = Get-ChildItem -Path $path
# Loop through each file object and print the modified filename
foreach ($file in $fileObjects) {
    # Extract the name from the full path using `-BaseName`
    $fileNameWithoutExtension = $file.BaseName
    # Replace underscores with spaces
    $modifiedFileName = $fileNameWithoutExtension.Replace("_", " ")
    Write-Host $modifiedFileName
}


az keyvault secret set --vault-name tce-nifi2-dev-dlh-kv --name "snowflake-dev-key"  --file "C:\Users\syrov\Downloads\rsa_key10.p8"
az keyvault secret set --vault-name tce-nifi2-dev-dlh-kv --name "test4"  --file "C:\Users\syrov\Downloads\rsa_key10.p8"

az keyvault secret show --name $SecretName --vault-name $KeyVaultName --query value

az keyvault secret show --vault-name tce-nifi2-dev-dlh-kv --name "snowflake-dev-key"  --query value -o tsv

az keyvault secret show --vault-name tce-nifi2-dev-dlh-kv --name "snowflake-dev-key" --query "{enabled: attributes.enabled, exp: attributes.expires}"



az keyvault secret show \
  --vault-name my-keyvault \
  --name "apple-private-key" \
  --query "value" -o tsv