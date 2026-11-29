import crypto from "crypto";
import type express from "express";

export type RealtimeEventName = "billing_state_updated" | "new_notification" | "connected";

interface SseClient {
  id: string;
  userId: string;
  res: express.Response;
  heartbeatTimer: ReturnType<typeof setInterval>;
}

interface SseTicketRecord {
  userId: string;
  email?: string;
  expiresAt: number;
}

/**
 * Real-Time Server-Sent Events (SSE) Hub for TalkyBean.
 *
 * - Uses single-use short-lived tickets (30s TTL) minted by POST /api/realtime/ticket
 *   so browser EventSource connections never leak long-lived Firebase JWTs in URLs/logs.
 * - Multiplexes multiple tabs/devices per userId safely.
 * - Emits idempotent event IDs and periodic 25s heartbeats for proxy keep-alive.
 */
export class RealtimeEventHub {
  private readonly clientsByUser = new Map<string, Set<SseClient>>();
  private readonly tickets = new Map<string, SseTicketRecord>();
  private readonly ticketSweepTimer: ReturnType<typeof setInterval>;

  constructor() {
    this.ticketSweepTimer = setInterval(() => {
      const now = Date.now();
      for (const [token, rec] of this.tickets.entries()) {
        if (now >= rec.expiresAt) {
          this.tickets.delete(token);
        }
      }
    }, 60_000);
    if (typeof this.ticketSweepTimer.unref === "function") {
      this.ticketSweepTimer.unref();
    }
  }

  public issueTicket(userId: string, email?: string): { ticket: string; expiresInSeconds: number } {
    const ticket = crypto.randomBytes(24).toString("base64url");
    const ttlMs = 30_000;
    this.tickets.set(ticket, {
      userId,
      email,
      expiresAt: Date.now() + ttlMs
    });
    return { ticket, expiresInSeconds: 30 };
  }

  public consumeTicket(ticket: string): { userId: string; email?: string } | null {
    if (!ticket || typeof ticket !== "string") return null;
    const record = this.tickets.get(ticket);
    if (!record) return null;
    this.tickets.delete(ticket); // Single-use ticket
    if (Date.now() >= record.expiresAt) return null;
    return { userId: record.userId, email: record.email };
  }

  public attachClient(userId: string, req: express.Request, res: express.Response): void {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const clientId = crypto.randomUUID();
    const heartbeatTimer = setInterval(() => {
      try {
        res.write(`: heartbeat ${Date.now()}\n\n`);
      } catch {
        this.detachClient(userId, client);
      }
    }, 25_000);
    if (typeof heartbeatTimer.unref === "function") {
      heartbeatTimer.unref();
    }

    const client: SseClient = { id: clientId, userId, res, heartbeatTimer };
    let bucket = this.clientsByUser.get(userId);
    if (!bucket) {
      bucket = new Set<SseClient>();
      this.clientsByUser.set(userId, bucket);
    }
    bucket.add(client);

    // Send initial connection confirmation
    this.writeEvent(client, "connected", { connectedAt: Date.now(), clientId });

    req.on("close", () => {
      this.detachClient(userId, client);
    });
  }

  private detachClient(userId: string, client: SseClient): void {
    clearInterval(client.heartbeatTimer);
    const bucket = this.clientsByUser.get(userId);
    if (bucket) {
      bucket.delete(client);
      if (bucket.size === 0) {
        this.clientsByUser.delete(userId);
      }
    }
    try {
      client.res.end();
    } catch {
      // Already closed
    }
  }

  private writeEvent(client: SseClient, eventName: RealtimeEventName, payload: unknown, eventId?: string): void {
    const id = eventId || `evt_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const serialized = JSON.stringify(payload);
    client.res.write(`id: ${id}\nevent: ${eventName}\ndata: ${serialized}\n\n`);
  }

  public emitToUser(userId: string, eventName: RealtimeEventName, payload: unknown, eventId?: string): number {
    const bucket = this.clientsByUser.get(userId);
    if (!bucket || bucket.size === 0) return 0;

    let delivered = 0;
    for (const client of Array.from(bucket)) {
      try {
        this.writeEvent(client, eventName, payload, eventId);
        delivered++;
      } catch {
        this.detachClient(userId, client);
      }
    }
    return delivered;
  }

  public getConnectedClientCount(): number {
    let total = 0;
    for (const set of this.clientsByUser.values()) {
      total += set.size;
    }
    return total;
  }
}
