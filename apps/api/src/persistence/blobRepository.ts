import { BlobServiceClient, BlockBlobClient, RestError } from "@azure/storage-blob";
import { PlannerState } from "../planning/types";
import { ConcurrentUpdateError, LoadedState, PlannerStateRepository } from "./plannerStateRepository";

/** Stores the planner state as one JSON blob, using the blob ETag for optimistic concurrency. */
export class BlobRepository implements PlannerStateRepository {
  private readonly blob: BlockBlobClient;
  private containerReady: Promise<unknown> | null = null;

  constructor(
    connectionString: string,
    containerName: string,
    blobName: string,
    private readonly seed: PlannerState,
  ) {
    const container = BlobServiceClient.fromConnectionString(connectionString).getContainerClient(containerName);
    this.blob = container.getBlockBlobClient(blobName);
    this.ensureContainer = () => (this.containerReady ??= container.createIfNotExists());
  }

  private readonly ensureContainer: () => Promise<unknown>;

  async load(): Promise<LoadedState> {
    await this.ensureContainer();
    try {
      const download = await this.blob.download();
      const content = await streamToString(download.readableStreamBody);
      return { state: JSON.parse(content) as PlannerState, version: download.etag ?? "" };
    } catch (error) {
      if (!(error instanceof RestError) || error.statusCode !== 404) throw error;
      const content = JSON.stringify(this.seed);
      const upload = await this.blob.upload(content, Buffer.byteLength(content), {
        conditions: { ifNoneMatch: "*" },
      });
      return { state: structuredClone(this.seed), version: upload.etag ?? "" };
    }
  }

  async save(state: PlannerState, version: string): Promise<void> {
    const content = JSON.stringify(state);
    try {
      await this.blob.upload(content, Buffer.byteLength(content), { conditions: { ifMatch: version } });
    } catch (error) {
      if (error instanceof RestError && error.statusCode === 412) {
        throw new ConcurrentUpdateError("Planner state blob changed during update");
      }
      throw error;
    }
  }
}

async function streamToString(stream: NodeJS.ReadableStream | undefined): Promise<string> {
  if (!stream) return "";
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}
