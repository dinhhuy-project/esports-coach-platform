import {expect,it} from "vitest";
import {createInput} from "@/modules/sync/checkpoint";
import {analyzeInput} from "@/modules/analytics/contracts";

it("defaults new sync requests to twenty and accepts the same analytics window",()=>{
  const playerId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  expect(createInput.parse({playerId})).toMatchObject({count:20,queueId:420});
  expect(createInput.parse({playerId,queueId:440,count:20})).toMatchObject({count:20,queueId:440});
  expect(analyzeInput.parse({limit:20})).toMatchObject({limit:20});
  expect(createInput.safeParse({playerId,count:21}).success).toBe(false);
  expect(createInput.safeParse({playerId,count:51}).success).toBe(false);
  expect(analyzeInput.safeParse({limit:21}).success).toBe(false);
  // Public callers cannot request a larger window.
  expect(createInput.safeParse({playerId,count:50}).success).toBe(false);
});
