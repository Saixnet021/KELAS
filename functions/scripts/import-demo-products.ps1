$ErrorActionPreference = 'Stop'
$env:CLOUDINARY_CLOUD_NAME = Read-Host -Prompt 'Cloudinary cloud name'
$env:CLOUDINARY_API_KEY = Read-Host -Prompt 'Cloudinary API key'
$secureSecret = Read-Host -Prompt 'Cloudinary API secret' -AsSecureString
$secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureSecret)
try {
	$env:CLOUDINARY_API_SECRET = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer)
	npm.cmd --prefix functions run import-products
	if ($LASTEXITCODE -ne 0) { throw 'La importación de productos falló.' }
}
finally {
	[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer)
	Remove-Item Env:CLOUDINARY_CLOUD_NAME, Env:CLOUDINARY_API_KEY, Env:CLOUDINARY_API_SECRET -ErrorAction SilentlyContinue
}
