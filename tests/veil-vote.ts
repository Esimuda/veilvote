import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { VeilVote } from "../target/types/veil_vote";

describe("veil_vote", () => {
  // Configure the client to use the local cluster.
  anchor.setProvider(anchor.AnchorProvider.env());

  const program = anchor.workspace.VeilVote as Program<VeilVote>;

  it("Creates a proposal successfully", async () => {
    // This is a basic test structure
    // Full implementation would require setting up accounts and testing the proposal creation
    console.log("Veil Vote program loaded successfully");
  });
});
