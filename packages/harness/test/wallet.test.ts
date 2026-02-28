import { describe, expect, it, vi, beforeEach } from "vitest";
import { createWalletTools, resolveWalletConfig } from "../src/wallet.js";

vi.mock("@openfort/openfort-node", () => {
  const mockAccount = {
    id: "acc_test123",
    address: "0x1234567890abcdef1234567890abcdef12345678",
    signMessage: vi.fn().mockResolvedValue("0xsig123"),
  };
  return {
    default: class MockOpenfort {
      accounts = {
        evm: {
          backend: {
            create: vi.fn().mockResolvedValue(mockAccount),
            list: vi.fn().mockResolvedValue({
              accounts: [mockAccount],
              total: 1,
            }),
            get: vi.fn().mockResolvedValue(mockAccount),
          },
        },
      };
      transactionIntents = {
        create: vi.fn().mockResolvedValue({
          id: "tin_test456",
          chainId: 80002,
          response: { status: "pending", transactionHash: undefined },
        }),
      };
    },
  };
});

describe("wallet tools", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("resolveWalletConfig returns undefined when wallet is not configured", () => {
    expect(resolveWalletConfig(undefined)).toBeUndefined();
    expect(resolveWalletConfig({})).toBeUndefined();
    expect(resolveWalletConfig({ wallet: { enabled: false } })).toBeUndefined();
  });

  it("resolveWalletConfig returns config when enabled", () => {
    const config = resolveWalletConfig({ wallet: { enabled: true } });
    expect(config).toEqual({ enabled: true });
  });

  it("creates 6 wallet tools", () => {
    const tools = createWalletTools({
      enabled: true,
      apiKey: "sk_test_123",
    });
    expect(tools).toHaveLength(6);
    const names = tools.map((t) => t.name);
    expect(names).toContain("wallet_create");
    expect(names).toContain("wallet_list");
    expect(names).toContain("wallet_get");
    expect(names).toContain("wallet_get_address");
    expect(names).toContain("wallet_sign_message");
    expect(names).toContain("wallet_send_transaction");
  });

  it("wallet_create returns id and address", async () => {
    const tools = createWalletTools({ enabled: true, apiKey: "sk_test_123" });
    const createTool = tools.find((t) => t.name === "wallet_create")!;
    const result = await createTool.handler(
      {},
      { runId: "r1", agentId: "a1", step: 1, workingDir: "/tmp", parameters: {} },
    );
    expect(result).toEqual({
      id: "acc_test123",
      address: "0x1234567890abcdef1234567890abcdef12345678",
    });
  });

  it("wallet_list returns accounts and total", async () => {
    const tools = createWalletTools({ enabled: true, apiKey: "sk_test_123" });
    const listTool = tools.find((t) => t.name === "wallet_list")!;
    const result = await listTool.handler(
      { limit: 5 },
      { runId: "r1", agentId: "a1", step: 1, workingDir: "/tmp", parameters: {} },
    );
    expect(result).toEqual({
      accounts: [{ id: "acc_test123", address: "0x1234567890abcdef1234567890abcdef12345678" }],
      total: 1,
    });
  });

  it("wallet_get returns account by id", async () => {
    const tools = createWalletTools({ enabled: true, apiKey: "sk_test_123" });
    const getTool = tools.find((t) => t.name === "wallet_get")!;
    const result = await getTool.handler(
      { id: "acc_test123" },
      { runId: "r1", agentId: "a1", step: 1, workingDir: "/tmp", parameters: {} },
    );
    expect(result).toEqual({
      id: "acc_test123",
      address: "0x1234567890abcdef1234567890abcdef12345678",
    });
  });

  it("wallet_get_address returns address", async () => {
    const tools = createWalletTools({ enabled: true, apiKey: "sk_test_123" });
    const getAddrTool = tools.find((t) => t.name === "wallet_get_address")!;
    const result = await getAddrTool.handler(
      { id: "acc_test123" },
      { runId: "r1", agentId: "a1", step: 1, workingDir: "/tmp", parameters: {} },
    );
    expect(result).toEqual({
      address: "0x1234567890abcdef1234567890abcdef12345678",
    });
  });

  it("wallet_sign_message returns signature", async () => {
    const tools = createWalletTools({ enabled: true, apiKey: "sk_test_123" });
    const signTool = tools.find((t) => t.name === "wallet_sign_message")!;
    const result = await signTool.handler(
      { id: "acc_test123", message: "hello" },
      { runId: "r1", agentId: "a1", step: 1, workingDir: "/tmp", parameters: {} },
    );
    expect(result).toEqual({ signature: "0xsig123" });
  });

  it("wallet_send_transaction creates transaction intent", async () => {
    const tools = createWalletTools({ enabled: true, apiKey: "sk_test_123" });
    const sendTool = tools.find((t) => t.name === "wallet_send_transaction")!;
    const result = await sendTool.handler(
      {
        account: "acc_test123",
        chainId: 80002,
        to: "0x1234567890abcdef1234567890abcdef12345678",
      },
      { runId: "r1", agentId: "a1", step: 1, workingDir: "/tmp", parameters: {} },
    );
    expect(result).toEqual({
      id: "tin_test456",
      chainId: 80002,
      status: "pending",
      transactionHash: undefined,
    });
  });

  it("wallet_get throws when neither id nor address provided", async () => {
    const tools = createWalletTools({ enabled: true, apiKey: "sk_test_123" });
    const getTool = tools.find((t) => t.name === "wallet_get")!;
    await expect(
      getTool.handler(
        {},
        { runId: "r1", agentId: "a1", step: 1, workingDir: "/tmp", parameters: {} },
      ),
    ).rejects.toThrow("Either id or address is required");
  });
});
