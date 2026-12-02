import fs from "fs";
import path from "path";
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

export type StorageBackend = "firestore" | "local_json";

interface FirestoreGlobalCache {
  initialized: boolean;
  app: App | null;
  db: Firestore | null;
  backend: StorageBackend;
  source: string;
}

declare global {
  var __nammaFirestoreCache: FirestoreGlobalCache | undefined;
}

function findLocalServiceAccountFile(): string | null {
  const cwd = process.cwd();
  const candidates: string[] = [];

  const envPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
  if (envPath) {
    candidates.push(path.isAbsolute(envPath) ? envPath : path.resolve(cwd, envPath));
  }

  candidates.push(path.join(cwd, "firebase-service-account.json"));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }

  try {
    const entries = fs
      .readdirSync(cwd)
      .filter((name) => /firebase-adminsdk.*\.json$/i.test(name))
      .sort();
    if (entries.length > 0) {
      const fullPath = path.join(cwd, entries[0]);
      if (fs.statSync(fullPath).isFile()) {
        return fullPath;
      }
    }
  } catch {
    // Ignore directory read errors
  }

  return null;
}

function initFirestoreSingleton(): FirestoreGlobalCache {
  if (globalThis.__nammaFirestoreCache?.initialized) {
    return globalThis.__nammaFirestoreCache;
  }

  let app: App | null = getApps()[0] ?? null;
  let source = "none";

  try {
    if (!app) {
      // Priority 1: Local service account file on disk
      const localFile = findLocalServiceAccountFile();
      if (localFile) {
        const raw = fs.readFileSync(localFile, "utf-8");
        const serviceAccount = JSON.parse(raw) as ServiceAccount;
        app = initializeApp({
          credential: cert(serviceAccount),
          projectId:
            (serviceAccount as { project_id?: string }).project_id ??
            serviceAccount.projectId,
        });
        source = `file:${path.basename(localFile)}`;
      }
      // Priority 2: Stringified JSON in FIREBASE_SERVICE_ACCOUNT_JSON
      else if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
        const serviceAccount = JSON.parse(
          process.env.FIREBASE_SERVICE_ACCOUNT_JSON.trim()
        ) as ServiceAccount;
        app = initializeApp({
          credential: cert(serviceAccount),
          projectId:
            (serviceAccount as { project_id?: string }).project_id ??
            serviceAccount.projectId,
        });
        source = "env:FIREBASE_SERVICE_ACCOUNT_JSON";
      }
      // Priority 3: Application Default Credentials on Cloud Run / GCP
      else if (
        process.env.K_SERVICE?.trim() ||
        process.env.GOOGLE_CLOUD_PROJECT?.trim()
      ) {
        const cloudProjectId =
          process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
          process.env.GCP_PROJECT?.trim() ||
          process.env.GCLOUD_PROJECT?.trim() ||
          "namma-fresh-bakes";
        app = initializeApp({
          credential: applicationDefault(),
          projectId: cloudProjectId,
        });
        source = `adc:cloud_run(${cloudProjectId})`;
      }
    } else {
      source = "existing_app";
    }

    if (app) {
      const db = getFirestore(app);
      if (!globalThis.__nammaFirestoreCache) {
        try {
          db.settings({ ignoreUndefinedProperties: true });
        } catch {
          // settings() may throw if already called in HMR; safe to ignore
        }
      }

      const cached: FirestoreGlobalCache = {
        initialized: true,
        app,
        db,
        backend: "firestore",
        source,
      };
      globalThis.__nammaFirestoreCache = cached;
      return cached;
    }
  } catch (err) {
    console.warn(
      "[Namma Fresh Bakes] Cloud Firestore initialization failed; falling back to local JSON:",
      err instanceof Error ? err.message : err
    );
  }

  const fallback: FirestoreGlobalCache = {
    initialized: true,
    app: null,
    db: null,
    backend: "local_json",
    source: "local_json",
  };
  globalThis.__nammaFirestoreCache = fallback;
  return fallback;
}

export function getFirestoreClient(): Firestore | null {
  return initFirestoreSingleton().db;
}

export function getStorageBackend(): StorageBackend {
  return initFirestoreSingleton().backend;
}
