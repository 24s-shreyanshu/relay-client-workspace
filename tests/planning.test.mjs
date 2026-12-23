import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { runtime } from "./helpers/runtime.mjs";

test("Project tasks preserve client data and enforce task privacy, editing scopes, versions, approvals, files and dependencies", async () => {
  const env = await runtime();
  try {
    const alice = env.client(),
      bob = env.client(),
      carol = env.client(),
      guest = env.client();
    for (const [name, client] of [
      ["owner", alice],
      ["bob", bob],
      ["carol", carol],
    ])
      await client("account/identity", "POST", {
        idToken: await env.sign(name),
      });
    const p = (
      await alice("developer/projects", "POST", {
        name: "Task planning",
        code: "TASK-TEST",
        password: "planning-test-password",
      })
    ).data;
    await alice("developer/projects/" + p.id + "/rows", "POST", {
      schemaVersion: 1,
      values: { client: "Keep this client", email: "private@example.invalid" },
    });
    const original = (await alice("account/projects/" + p.id)).data.project;
    for (const client of [bob, carol])
      await client("account/join", "POST", {
        code: p.code,
        password: "planning-test-password",
      });
    const base = "workspaces/" + p.id + "/planning",
      state = async (client = alice) => (await client(base)).data;
    let d = await state();
    assert.equal(d.settings.enabled, false);
    const bobId = d.members.find((m) => m.name === "bob").id,
      carolId = d.members.find((m) => m.name === "carol").id;
    assert.equal((await guest(base)).status, 401);
    assert.equal(
      (
        await bob(base + "/settings", "PUT", {
          revision: 0,
          settings: { enabled: true },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await alice(base + "/settings", "PUT", {
          revision: d.revision,
          settings: {
            enabled: true,
            planning: true,
            reports: true,
            automation: true,
            requests: true,
            customFields: true,
          },
        })
      ).status,
      200,
    );
    const create = async (body) => {
        const r = await alice(base + "/tasks", "POST", body);
        assert.equal(r.status, 201, JSON.stringify(r.data));
        return r.data.id;
      },
      task = async (id) => (await state()).tasks.find((t) => t.id === id);
    assert.equal((await guest("account/work-search?q=Secret")).status, 401);
    const secret = await create({
        title: "Secret budget",
        assignee: carolId,
        visibility: "assigned",
      }),
      shared = await create({ title: "Team task", visibility: "team" }),
      assigned = await create({
        title: "Bob assigned task",
        assignee: bobId,
        visibility: "assigned",
      });
    assert.equal(
      JSON.stringify(await state(bob)).includes("Secret budget"),
      false,
    );
    assert.deepEqual(
      (await bob("account/work-search?q=Secret")).data.results,
      [],
    );
    assert.equal(
      (await alice("account/work-search?q=Secret")).data.results.length,
      1,
    );
    assert.equal((await state(bob)).tasks.length, 2);
    let t = await task(assigned);
    assert.equal(
      (
        await bob(base + "/tasks/" + assigned, "PATCH", {
          version: t.version,
          action: "status",
          status: "Doing",
        })
      ).status,
      403,
    );
    await alice("workspaces/" + p.id + "/permissions/" + bobId, "PATCH", {
      canEdit: true,
    });
    assert.equal(
      (
        await bob(base + "/tasks/" + secret, "PATCH", {
          version: 0,
          action: "watch",
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await bob(base + "/tasks/" + shared, "PATCH", {
          version: 0,
          action: "status",
          status: "Doing",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await bob(base + "/tasks/" + assigned, "PATCH", {
          version: t.version,
          action: "status",
          status: "Doing",
          assignee: carolId,
          visibility: "team",
        })
      ).status,
      200,
    );
    assert.equal((await task(assigned)).assignee, bobId);
    assert.equal((await task(assigned)).visibility, "assigned");
    assert.equal(
      (
        await bob(base + "/tasks/" + assigned, "PATCH", {
          version: t.version,
          action: "status",
          status: "Review",
        })
      ).status,
      409,
    );
    t = await task(assigned);
    assert.equal(
      (
        await bob(base + "/tasks/" + assigned, "PATCH", {
          version: t.version,
          action: "edit",
          title: "Forged title",
        })
      ).status,
      403,
    );
    const goal = await create({ title: "Larger result", type: "Goal" }),
      child = await create({
        title: "A smaller step",
        type: "Step",
        parentId: goal,
      });
    assert.equal(
      (
        await alice(base + "/tasks/" + goal, "PATCH", {
          version: 0,
          parentId: child,
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await alice(base + "/tasks/" + goal, "PATCH", {
          version: 0,
          duplicateOf: goal,
        })
      ).status,
      400,
    );
    const first = await create({ title: "First step" }),
      second = await create({ title: "Depends on first", blockedBy: [first] });
    assert.equal(
      (
        await alice(base + "/tasks/" + first, "PATCH", {
          version: 0,
          blockedBy: [second],
        })
      ).status,
      400,
    );
    assert.equal((await task(first)).blockedBy.length, 0);
    assert.equal(
      (
        await alice(base + "/tasks/" + second, "PATCH", {
          version: 0,
          action: "status",
          status: "Done",
        })
      ).status,
      409,
    );
    await alice(base + "/tasks/" + first, "PATCH", {
      version: 0,
      action: "status",
      status: "Done",
    });
    assert.equal(
      (
        await alice(base + "/tasks/" + first, "PATCH", {
          version: 1,
          action: "archive",
          archived: true,
        })
      ).status,
      409,
    );
    t = await task(second);
    await alice(base + "/tasks/" + second, "PATCH", {
      version: t.version,
      checklist: [{ title: "Check delivery" }],
    });
    t = await task(second);
    assert.equal(
      (
        await alice(base + "/tasks/" + second, "PATCH", {
          version: t.version,
          action: "status",
          status: "Done",
        })
      ).status,
      409,
    );
    await alice(base + "/tasks/" + second, "PATCH", {
      version: t.version,
      action: "check",
      itemId: t.checklist[0].id,
      done: true,
    });
    d = await state();
    await alice(base + "/settings", "PUT", {
      revision: d.revision,
      settings: { approval: true },
    });
    t = await task(assigned);
    await bob(base + "/tasks/" + assigned, "PATCH", {
      version: t.version,
      action: "status",
      status: "Review",
    });
    t = await task(assigned);
    assert.equal(
      (
        await bob(base + "/tasks/" + assigned, "PATCH", {
          version: t.version,
          action: "approve",
          status: "Done",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await alice(base + "/tasks/" + assigned, "PATCH", {
          version: t.version,
          action: "status",
          status: "Done",
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await alice(base + "/tasks/" + assigned, "PATCH", {
          version: t.version,
          action: "approve",
          status: "Done",
        })
      ).status,
      200,
    );
    t = await task(secret);
    const upload = await alice(base + "/files", "POST", {
      taskId: secret,
      version: t.version,
      filename: "private.txt",
      mime: "text/plain",
      base64: Buffer.from("private attachment").toString("base64"),
    });
    assert.equal(upload.status, 200, JSON.stringify(upload.data));
    const file = (await task(secret)).files[0];
    assert.equal(
      (await bob(base + "/files/" + file.id + "?task=" + secret)).status,
      404,
    );
    assert.equal(
      (await carol(base + "/files/" + file.id + "?task=" + secret)).data.base64,
      Buffer.from("private attachment").toString("base64"),
    );
    t = await task(assigned);
    const message = "<img src=x onerror=alert(1)>";
    assert.equal(
      (
        await bob(base + "/tasks/" + assigned, "PATCH", {
          version: t.version,
          action: "comment",
          message,
          mentions: [carolId],
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await bob(base + "/tasks/" + assigned, "PATCH", {
          version: t.version,
          action: "comment",
          message,
        })
      ).status,
      200,
    );
    t = await task(assigned);
    assert.equal(
      (
        await bob(base + "/tasks/" + assigned, "PATCH", {
          version: t.version,
          action: "time",
          hours: -1,
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await bob(base + "/tasks/" + assigned, "PATCH", {
          version: t.version,
          action: "time",
          hours: 1.5,
          date: "2026-12-23",
          note: "Testing",
        })
      ).status,
      200,
    );
    const removal = await create({ title: "Unneeded task" });
    let removable = await task(removal);
    assert.equal(
      (
        await bob(base + "/tasks/" + shared, "DELETE", {
          version: 0,
          confirmationNumber: 2,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await alice(base + "/tasks/" + removal, "DELETE", {
          version: removable.version,
          confirmationNumber: removable.number,
        })
      ).status,
      409,
    );
    await alice(base + "/tasks/" + removal, "PATCH", {
      version: removable.version,
      action: "archive",
      archived: true,
    });
    removable = await task(removal);
    assert.equal(
      (
        await alice(base + "/tasks/" + removal, "DELETE", {
          version: removable.version,
          confirmationNumber: 0,
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await alice(base + "/tasks/" + removal, "DELETE", {
          version: removable.version,
          confirmationNumber: removable.number,
        })
      ).status,
      200,
    );
    assert.equal(
      (await state()).tasks.some((t) => t.id === removal),
      false,
    );
    const nextId = await create({ title: "Next task" });
    assert((await task(nextId)).number > removable.number);
    assert.deepEqual(
      (await alice("account/projects/" + p.id)).data.project,
      original,
    );
  } finally {
    await env.close();
  }
});

test("Planning fields, rules, bulk changes, public forms, archives and import retries work without exposing private tasks", async () => {
  const env = await runtime();
  try {
    const owner = env.client(),
      member = env.client(),
      guest = env.client();
    for (const [name, c] of [
      ["planner", owner],
      ["teammate", member],
    ])
      await c("account/identity", "POST", { idToken: await env.sign(name) });
    const p = (
      await owner("developer/projects", "POST", {
        name: "Planning tools",
        code: "TOOLS-TEST",
        password: "planning-test-password",
      })
    ).data;
    await member("account/join", "POST", {
      code: p.code,
      password: "planning-test-password",
    });
    const base = "workspaces/" + p.id + "/planning",
      read = async (c) => (await (c || owner)(base)).data;
    let d = await read();
    await owner(base + "/settings", "PUT", {
      revision: d.revision,
      settings: {
        enabled: true,
        planning: true,
        reports: true,
        automation: true,
        requests: true,
        customFields: true,
        fields: [
          { name: "Hours", type: "number" },
          { name: "Rate", type: "number" },
        ],
      },
    });
    d = await read();
    const [a, b] = d.settings.fields;
    assert.equal(
      (
        await owner(base + "/settings", "PUT", {
          revision: d.revision,
          settings: {
            fields: [
              ...d.settings.fields,
              {
                name: "Cost",
                type: "calculated",
                operation: "product",
                left: a.id,
                right: b.id,
              },
            ],
          },
        })
      ).status,
      200,
    );
    d = await read();
    await owner(base + "/rules", "POST", {
      revision: d.revision,
      name: "Prioritize new work",
      trigger: "created",
      action: "priority",
      value: "High",
    });
    const id = (
      await owner(base + "/tasks", "POST", {
        title: "A task",
        custom: { [a.id]: 2, [b.id]: 35 },
      })
    ).data.id;
    d = await read();
    assert.equal(d.tasks[0].custom[d.settings.fields[2].id], 70);
    assert.equal(d.tasks[0].priority, "High");
    assert.equal(
      (
        await owner(base + "/settings", "PUT", {
          revision: d.revision,
          settings: { fields: [] },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await owner(base + "/tasks/bulk", "POST", {
          revision: d.revision,
          ids: [id, "00000000-0000-0000-0000-000000000000"],
          priority: "Urgent",
        })
      ).status,
      404,
    );
    assert.equal((await read()).tasks[0].priority, "High");
    d = await read();
    assert.equal(
      (
        await owner(base + "/tasks/bulk", "POST", {
          revision: d.revision,
          ids: [id],
          priority: "Low",
        })
      ).status,
      200,
    );
    d = await read();
    await owner(base + "/cycles", "POST", {
      revision: d.revision,
      name: "This week",
      start: "2026-12-21",
      end: "2026-12-27",
    });
    d = await read();
    await owner(base + "/tasks/" + id, "PATCH", {
      version: d.tasks[0].version,
      cycleId: d.cycles[0].id,
    });
    d = await read();
    await owner(base + "/cycles/" + d.cycles[0].id, "PATCH", {
      revision: d.revision,
      state: "finished",
    });
    assert((await read()).cycles[0].summary);
    assert.equal((await read(member)).cycles[0].summary, undefined);
    const rows = [
      { title: "Imported one" },
      { title: "Imported two", type: "Fix" },
    ];
    d = await read();
    const input = { revision: d.revision, batchId: randomUUID(), tasks: rows };
    assert.equal(
      (await owner(base + "/tasks/import", "POST", input)).status,
      200,
    );
    assert.equal(
      (await owner(base + "/tasks/import", "POST", input)).data.idempotent,
      true,
    );
    assert.equal(
      (
        await owner(base + "/tasks/import", "POST", {
          ...input,
          tasks: [{ title: "Different intent" }],
        })
      ).status,
      409,
    );
    d = await read();
    assert.equal(
      (
        await owner(base + "/tasks/import", "POST", {
          revision: d.revision,
          batchId: randomUUID(),
          tasks: [{ title: "Must rollback" }, { title: "" }],
        })
      ).status,
      400,
    );
    assert.equal(
      (await read()).tasks.some((t) => t.title === "Must rollback"),
      false,
    );
    d = await read();
    const form = (await owner(base + "/form", "POST", { revision: d.revision }))
        .data,
      link = "public-requests/" + p.id + "/" + form.token;
    assert.deepEqual((await guest(link)).data, { name: "Planning tools" });
    assert.equal(
      (
        await guest(link, "POST", {
          title: "Customer request",
          email: "person@example.invalid",
          description: "Please call",
        })
      ).status,
      201,
    );
    // A request holds a customer's email, so only the owner and admins see it.
    assert.equal(
      (await read(member)).tasks.some((t) => t.title === "Customer request"),
      false,
    );
    assert((await read()).tasks.some((t) => t.title === "Customer request"));
    assert.equal(
      (await guest("public-requests/" + p.id + "/" + "0".repeat(64))).status,
      404,
    );
    d = await read();
    await owner(base + "/form", "POST", {
      revision: d.revision,
      enabled: false,
    });
    assert.equal((await guest(link)).status, 404);
    d = await read();
    await owner(base + "/settings", "PUT", {
      revision: d.revision,
      settings: { archived: true },
    });
    assert.equal(
      (await owner(base + "/tasks", "POST", { title: "No writes" })).status,
      409,
    );
    d = await read();
    await owner(base + "/settings", "PUT", {
      revision: d.revision,
      settings: { archived: false },
    });
    assert.equal((await read()).settings.archived, false);
    await owner("account/projects/" + p.id, "DELETE", {
      confirmationCode: p.code,
    });
    assert.equal((await owner(base)).status, 404);
  } finally {
    await env.close();
  }
});
