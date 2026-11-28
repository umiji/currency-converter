// 端末の中の保存の窓口（R-PLAT-02、設計書 4.7 節）。中身は IndexedDB（idb-keyval）。
// スマホのアプリにするときは、この中身だけを差し替える。
// 全部の値に形の版の番号を付け、読めない値は捨てて初期の値に戻す（R-OFF-06）。
import { get, set, del } from 'idb-keyval';

interface Envelope<T> {
  v: number;
  data: T;
}

export const SCHEMA_VERSION = 1;

/**
 * 値を読む。validate が undefined を返したら、壊れた値として捨てる。
 * migrate は、古い版の値を今の版の形に変える（第 1 段階では版 1 だけ）。
 */
export async function load<T>(key: string, validate: (raw: unknown) => T | undefined): Promise<T | undefined> {
  try {
    const env = (await get(key)) as Envelope<unknown> | undefined;
    if (!env || typeof env !== 'object' || typeof env.v !== 'number') return undefined;
    if (env.v > SCHEMA_VERSION) return undefined; // 新しい版のアプリが書いた値は読まない
    return validate(env.data);
  } catch {
    return undefined;
  }
}

export async function save<T>(key: string, data: T): Promise<void> {
  try {
    await set(key, { v: SCHEMA_VERSION, data } satisfies Envelope<T>);
  } catch {
    // 保存できなくても、アプリは止めない（プライベートブラウズなど）
  }
}

export async function remove(key: string): Promise<void> {
  try {
    await del(key);
  } catch {
    // 消せなくても止めない
  }
}

/** 保存したデータを消さないよう、端末に求める（設計書 9.2 節） */
export async function requestPersistence(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // 使えない端末では何もしない
  }
}
