# KAT Protocol Architecture statement — DeWayn, 2026-12-12 11:20 EST
Status: received, NOT yet confirmed as locked decisions. Prototype re-uploaded same message; byte-identical to original (sha256 830713d6..., 15,894 bytes).

Verbatim points:
- Technical constraints as a moat; automate liquidity through protocol-owned mechanisms; replace hype with verified on-chain utility.
- The Moat: strict 65-kilobyte limits force creators to build lean.
- Smart Staking: dynamic token locks penalize static spam, reward utility/code/interactive audio.
- Unified Portal: indexer + mempool + explorer + rune etcher under one roof, Voltron-inspired minigames during block confirmation.
- Protocol Liquidity: pre-mined tokens avoid dumps, funding validator security 60% / creator grants 40%.
- Sovereign Minting: creators choose fair distribution or controlled pre-mines, tracked on UTXO base layer.

## Conflicts / new vs recorded decisions — needs DeWayn's call
1. 65 KB limit: new number. Guardians directive targeted ~16 KB viewer. Is 65 KB the chain inscription cap?
2. Premine 60/40 validator/creator grants: recorded premine is 210,000 KAT slow-drip as DeWayn decides, consensus-locked to his address (blocked on kat1 address + D13). Does 60/40 replace that?
3. Smart Staking dynamic locks: recorded bond is 1,000 KAT watched bond, spend = lose eligibility, no slashing. Dynamic locks penalizing spam is a different mechanism.
4. Validators: recorded chain is PoW (merged mining/AuxPoW, RandomX statements). "Validator security" implies staking/validators — which model governs?
5. Guardians in portal: Five Guardians as the Voltron-inspired minigame/engagement layer during block confirmation — ties Guardians to Unified Portal, beyond standalone inscription.

## DeWayn, 2026-12-12 11:21 EST: "Everything"
Interpreted: the architecture is BOTH locked direction AND pitch framing — all five points stand. Reconciliation design still owed: how validator-security funding coexists with PoW/merged mining, how 60/40 premine split relates to the 210,000 KAT premine, how dynamic smart-staking locks relate to the 1,000 KAT watched bond, and 65 KB cap vs ~16 KB Guardians viewer target.

## Clarification — DeWayn, 2026-12-12 11:23 EST
Guardians are mainly for the block explorer, mempool, and indexer. They watch and defend the KAT chain.
A.I.M. recommendation: Guardians = Unified Portal layer, each lion bound to a real subsystem with real data (FORGE=etch/inscribe, SENTINEL=mempool/watch, PULSE=block heartbeat, NEXUS=indexer/relay, SOVEREIGN=explorer/command). Fusion = all five subsystems represented and healthy. Standalone inscription stays the lightweight viewer; portal is the extended build. Premine/staking reconciliation proceeds separately and does not block the portal.
