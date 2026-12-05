import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { PlannerState } from "../planning/types";
import { ConcurrentUpdateError, LoadedState, PlannerStateRepository } from "./plannerStateRepository";

/** Stores the planner state in a local JSON file; intended for development. */
export class JsonFileRepository implements PlannerStateRepository {
  constructor(
    private readonly filePath: string,
    private readonly seed: PlannerState,
  ) {}

  async load(): Promise<LoadedState> {
    let content: string;
    try {
      content = await readFile(this.filePath, "utf8");
    } catch {
      content = JSON.stringify(this.seed);
      await mkdir(dirname(this.filePath), { recursive: true });
      await writeFile(this.filePath, content);
    }
    return { state: JSON.parse(content) as PlannerState, version: hash(content) };
  }

  async save(state: PlannerState, version: string): Promise<void> {
    const current = await this.load();
    if (current.version !== version) throw new ConcurrentUpdateError("Planner state file changed during update");
    await writeFile(this.filePath, JSON.stringify(state));
  }
}

function hash(content: string): string {
  return createHash("sha1").update(content).digest("hex");
}
