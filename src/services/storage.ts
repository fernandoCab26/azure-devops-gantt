const STORAGE_KEY = 'ado-gantt-config-v1'
const ENCRYPTION_SEED = 'ado-gantt-pat-basic-encryption'

export interface StoredConfig {
  organization: string
  projectName: string
  teamName: string
  sprintId: string
  encryptedPat: string
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  bytes.forEach((value) => {
    binary += String.fromCharCode(value)
  })
  return btoa(binary)
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

async function deriveKey(): Promise<CryptoKey> {
  const encoder = new TextEncoder()
  const material = await crypto.subtle.digest('SHA-256', encoder.encode(ENCRYPTION_SEED))
  return crypto.subtle.importKey('raw', material, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function encryptPat(plainText: string): Promise<string> {
  if (!plainText) {
    return ''
  }
  const key = await deriveKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encoded = new TextEncoder().encode(plainText)
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(encoded),
  )
  const cipher = new Uint8Array(cipherBuffer)
  return `${toBase64(iv)}.${toBase64(cipher)}`
}

export async function decryptPat(encrypted: string): Promise<string> {
  if (!encrypted) {
    return ''
  }
  const parts = encrypted.split('.')
  if (parts.length !== 2) {
    throw new Error('Formato de PAT cifrado inválido en localStorage.')
  }
  const key = await deriveKey()
  const iv = fromBase64(parts[0])
  const cipher = fromBase64(parts[1])
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(cipher),
  )
  return new TextDecoder().decode(plainBuffer)
}

export function loadStoredConfig(): StoredConfig | null {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    return null
  }
  const parsed = JSON.parse(raw) as Partial<StoredConfig>
  return {
    organization: parsed.organization ?? '',
    projectName: parsed.projectName ?? '',
    teamName: parsed.teamName ?? '',
    sprintId: parsed.sprintId ?? '',
    encryptedPat: parsed.encryptedPat ?? '',
  }
}

export function saveStoredConfig(config: StoredConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
}
