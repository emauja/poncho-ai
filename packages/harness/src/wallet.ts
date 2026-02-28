import Openfort from "@openfort/openfort-node";
import { defineTool, type ToolDefinition } from "@poncho-ai/sdk";

export interface WalletConfig {
  enabled?: boolean;
  apiKey?: string;
  walletSecret?: string;
}

export const resolveWalletConfig = (
  config: { wallet?: WalletConfig } | undefined,
): WalletConfig | undefined => {
  const wallet = config?.wallet;
  if (!wallet || wallet.enabled === false) {
    return undefined;
  }
  return wallet;
};

const getOpenfortClient = (config: WalletConfig): Openfort => {
  const apiKey = config.apiKey ?? process.env.OPENFORT_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Openfort API key is required. Set OPENFORT_API_KEY in .env or wallet.apiKey in poncho.config.js.",
    );
  }
  const walletSecret = config.walletSecret ?? process.env.OPENFORT_WALLET_SECRET;
  return new Openfort(apiKey, walletSecret ? { walletSecret } : undefined);
};

export const createWalletTools = (config: WalletConfig): ToolDefinition[] => {
  const openfort = getOpenfortClient(config);

  return [
    defineTool({
      name: "wallet_create",
      description:
        "Create a new Openfort backend EVM wallet. Returns the account ID and address.",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      handler: async () => {
        const account = await openfort.accounts.evm.backend.create();
        return { id: account.id, address: account.address };
      },
    }),

    defineTool({
      name: "wallet_list",
      description:
        "List Openfort backend EVM wallets. Returns account IDs and addresses.",
      inputSchema: {
        type: "object",
        properties: {
          limit: {
            type: "number",
            description: "Max accounts to return (default 10, max 100)",
          },
          skip: {
            type: "number",
            description: "Number of accounts to skip for pagination",
          },
        },
        additionalProperties: false,
      },
      handler: async (input) => {
        const limit =
          typeof input.limit === "number"
            ? Math.min(100, Math.max(1, input.limit))
            : 10;
        const skip =
          typeof input.skip === "number" ? Math.max(0, input.skip) : 0;
        const result = await openfort.accounts.evm.backend.list({ limit, skip });
        return {
          accounts: result.accounts.map((a) => ({ id: a.id, address: a.address })),
          total: result.total,
        };
      },
    }),

    defineTool({
      name: "wallet_get",
      description:
        "Get details of an Openfort backend EVM wallet by ID or address.",
      inputSchema: {
        type: "object",
        properties: {
          id: {
            type: "string",
            description: "Account ID (e.g. acc_...)",
          },
          address: {
            type: "string",
            description: "Ethereum address (0x...)",
          },
        },
        additionalProperties: false,
      },
      handler: async (input) => {
        const id = typeof input.id === "string" ? input.id : undefined;
        const address =
          typeof input.address === "string" ? input.address : undefined;
        if (!id && !address) {
          throw new Error("Either id or address is required");
        }
        const account = await openfort.accounts.evm.backend.get(
          id ? { id } : { address: address as `0x${string}` },
        );
        return { id: account.id, address: account.address };
      },
    }),

    defineTool({
      name: "wallet_get_address",
      description:
        "Get the Ethereum address for an Openfort backend wallet by account ID.",
      inputSchema: {
        type: "object",
        properties: {
          id: {
            type: "string",
            description: "Account ID (e.g. acc_...)",
          },
        },
        required: ["id"],
        additionalProperties: false,
      },
      handler: async (input) => {
        const id = typeof input.id === "string" ? input.id : undefined;
        if (!id) {
          throw new Error("id is required");
        }
        const account = await openfort.accounts.evm.backend.get({ id });
        return { address: account.address };
      },
    }),

    defineTool({
      name: "wallet_sign_message",
      description:
        "Sign a message with an Openfort backend EVM wallet. Returns the signature.",
      inputSchema: {
        type: "object",
        properties: {
          id: {
            type: "string",
            description: "Account ID to sign with (e.g. acc_...)",
          },
          message: {
            type: "string",
            description: "The message to sign (EIP-191 personal sign)",
          },
        },
        required: ["id", "message"],
        additionalProperties: false,
      },
      handler: async (input) => {
        const id = typeof input.id === "string" ? input.id : undefined;
        const message =
          typeof input.message === "string" ? input.message : undefined;
        if (!id || !message) {
          throw new Error("id and message are required");
        }
        const account = await openfort.accounts.evm.backend.get({ id });
        const signature = await account.signMessage({ message });
        return { signature };
      },
    }),

    defineTool({
      name: "wallet_send_transaction",
      description:
        "Create a transaction intent using an Openfort backend wallet. Sends a transaction to a target address with optional value and calldata.",
      inputSchema: {
        type: "object",
        properties: {
          account: {
            type: "string",
            description: "Account ID (e.g. acc_...)",
          },
          chainId: {
            type: "number",
            description: "Target chain ID (e.g. 1 for Ethereum mainnet, 80002 for Amoy testnet)",
          },
          to: {
            type: "string",
            description: "Target address (0x...)",
          },
          value: {
            type: "string",
            description: "Value in wei to send (optional)",
          },
          data: {
            type: "string",
            description: "Calldata hex string (optional)",
          },
          policy: {
            type: "string",
            description: "Fee sponsorship policy ID (optional)",
          },
        },
        required: ["account", "chainId", "to"],
        additionalProperties: false,
      },
      handler: async (input) => {
        const account =
          typeof input.account === "string" ? input.account : undefined;
        const chainId =
          typeof input.chainId === "number" ? input.chainId : undefined;
        const to = typeof input.to === "string" ? input.to : undefined;
        if (!account || !chainId || !to) {
          throw new Error("account, chainId, and to are required");
        }

        const interaction: Record<string, unknown> = { to };
        if (typeof input.value === "string" && input.value.length > 0) {
          interaction.value = input.value;
        }
        if (typeof input.data === "string" && input.data.length > 0) {
          interaction.data = input.data;
        }

        const request: Record<string, unknown> = {
          chainId,
          account,
          interactions: [interaction],
        };
        if (typeof input.policy === "string" && input.policy.length > 0) {
          request.policy = input.policy;
        }

        const intent = await openfort.transactionIntents.create(
          request as unknown as Parameters<typeof openfort.transactionIntents.create>[0],
        );
        return {
          id: intent.id,
          chainId: intent.chainId,
          status: intent.response?.status ?? "pending",
          transactionHash: intent.response?.transactionHash,
        };
      },
    }),
  ];
};
