import { Directory, File, Paths } from "expo-file-system"

import { FILLER, isLeftoverUri } from "./leftovers"
import { listSessions } from "./sessions"

/**
 * How much space MirrorStep takes on the phone, and clearing what it leaves behind.
 *
 * Kept: each practice's folder in Documents/sessions/<id> (the reference video, every take's
 * video, pose and score files). Leftovers: share videos and pictures made for Download or Share,
 * recordings already copied into a practice, and picked videos already copied in. Those sit in
 * Caches or tmp as files named mirrorstep-…, plus the photo picker's own copies.
 */

export type StorageReport = {
  /** Everything MirrorStep keeps plus its leftovers, in bytes. */
  total: number
  practices: number
  takes: number
  /** The practices' own files. */
  kept: number
  /** Files that can go without losing anything. */
  leftovers: number
  leftoverFiles: number
  /** Free space left on the phone, if the system says. */
  free: number | null
}

function tmpDir(): Directory | null {
  try {
    const doc = Paths.document.uri
    if (!/\/Documents\/?$/.test(doc)) return null
    return new Directory(doc.replace(/\/Documents\/?$/, "/tmp/"))
  } catch {
    return null
  }
}

function sizeOf(dir: Directory): number {
  let total = 0
  try {
    if (!dir.exists) return 0
    for (const item of dir.list()) {
      if (item instanceof Directory) total += sizeOf(item)
      else total += item.size || 0
    }
  } catch {
    // A folder we can't read counts as empty.
  }
  return total
}

/** Our own leftover files in Caches and tmp, with the picker's copies. */
function leftoverFiles(olderThanMs = 0): File[] {
  const out: File[] = []
  const now = Date.now()
  const old = (f: File) => olderThanMs <= 0 || (f.modificationTime ?? now) < now - olderThanMs
  const scan = (dir: Directory | null, all: boolean) => {
    try {
      if (!dir?.exists) return
      for (const item of dir.list()) {
        if (item instanceof Directory) {
          if (all) scan(item, true)
          continue
        }
        if (item.name === FILLER) continue
        if ((all || item.name.startsWith("mirrorstep-")) && old(item)) out.push(item)
      }
    } catch {
      // Skip what we can't read.
    }
  }
  scan(Paths.cache, false)
  scan(tmpDir(), false)
  scan(new Directory(Paths.cache, "ImagePicker"), true)
  return out
}

export function measureStorage(): StorageReport {
  const sessions = listSessions()
  const kept = sizeOf(new Directory(Paths.document, "sessions"))
  const files = leftoverFiles()
  const leftovers = files.reduce((s, f) => s + (f.size || 0), 0)
  let free: number | null = null
  try {
    free = Paths.availableDiskSpace
  } catch {
    free = null
  }
  return {
    total: kept + leftovers,
    practices: sessions.length,
    takes: sessions.reduce((s, x) => s + x.takes.length, 0),
    kept,
    leftovers,
    leftoverFiles: files.length,
    free,
  }
}

/** Deletes leftovers; with olderThanMs, only those not touched for that long. Returns bytes freed. */
export function clearLeftovers(olderThanMs = 0): number {
  let freed = 0
  for (const f of leftoverFiles(olderThanMs)) {
    try {
      const n = f.size || 0
      f.delete()
      freed += n
    } catch {
      // Still in use or already gone.
    }
  }
  return freed
}

/** Deletes share videos and pictures once they've been saved or shared. Never touches takes. */
export function removeShareFiles(uris: string[]): void {
  for (const uri of uris) {
    if (!isLeftoverUri(uri)) continue
    try {
      const f = new File(uri)
      if (f.exists) f.delete()
    } catch {
      // Already gone.
    }
  }
}

/** "1.2 GB", "340 MB", "12 KB". */
export function formatBytes(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)} GB`
  if (n >= 1e6) return `${Math.round(n / 1e6)} MB`
  if (n >= 1e3) return `${Math.round(n / 1e3)} KB`
  return `${n} B`
}
