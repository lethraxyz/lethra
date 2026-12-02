import { CONTRACT_NAME, CONTRACTS, deskLive } from "@/config/contracts";
import { explorerAddress } from "@/config/brand";
import { DeskActivity } from "@/components/desk/DeskActivity";

/** States plainly whether the desk contract exists yet, and what that means on this page. */
export function DeskNotice({ what }: { what: string }) {
  if (deskLive())
    return (
      <p className="note good" data-testid="desk-live">
        {CONTRACT_NAME} is live at{" "}
        <a className="ulink mono text-[13px] break-all" href={`${explorerAddress(CONTRACTS.desk)}?tab=logs`} target="_blank" rel="noreferrer">
          {CONTRACTS.desk}
        </a>
        .
        <DeskActivity />
      </p>
    );
  return (
    <p className="note warn" data-testid="desk-not-deployed">
      {CONTRACT_NAME} is not deployed yet, so {what} is off. Everything else on this page runs for real: orders are built and sealed in
      this browser, and the dry run shows the exact calldata the wallet would send.
    </p>
  );
}
