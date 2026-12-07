import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * ⚠ ARMAZENAMENTO PROVISÓRIO — apenas para demonstração local até a Fase 3.
 * Lista de registros em um arquivo JSON, com operações serializadas dentro
 * do processo (ler → decidir → gravar sem concorrência) e escrita atômica.
 */
export class JsonFileStore<T> {
  private readonly filePath: string;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  /**
   * Executa `fn` com exclusividade. Se `fn` devolver `records`, a lista é
   * regravada; o `result` é repassado a quem chamou.
   */
  transaction<R>(fn: (records: T[]) => Promise<{ records?: T[]; result: R }> | { records?: T[]; result: R }): Promise<R> {
    const run = this.queue.then(async () => {
      const current = await this.readAll();
      const { records, result } = await fn(current);
      if (records) await this.writeAll(records);
      return result;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async readAll(): Promise<T[]> {
    try {
      return JSON.parse(await readFile(this.filePath, "utf8")) as T[];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }

  private async writeAll(records: T[]): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    await writeFile(tmp, JSON.stringify(records, null, 2), "utf8");
    // No Windows, antivírus/indexadores podem travar o arquivo por instantes.
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(tmp, this.filePath);
        return;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (attempt >= 5 || (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES")) throw error;
        await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
      }
    }
  }
}
