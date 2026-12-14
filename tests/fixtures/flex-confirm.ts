import {evidenceDigest} from "../../src/lib/evidence-digest";
import {sharedReportSchema} from "../../src/engines/lineup/shared-snapshot";
import {sharedMatchReport} from "../../src/engines/lineup/shared-report";
import type {FlexContext,FlexAssignment} from "../../src/engines/lineup/flex-types";
export async function flexConfirmationInput(ctx:FlexContext,assignments:FlexAssignment[]=ctx.members.slice(0,5).map(m=>({id:m.id,role:m.primaryRole}))){
 const report=sharedReportSchema.parse(sharedMatchReport(ctx,assignments));
 return {expectedRevision:0,source:ctx.source,patch:ctx.patch,asOf:ctx.asOf,exactRoles:false,assignments,evidenceDigest:await evidenceDigest(report)};
}
