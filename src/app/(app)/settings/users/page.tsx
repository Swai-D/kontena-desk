import { AddPanel } from "@/components/ui/AddPanel";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PASSWORD_MIN } from "@/lib/auth/constants";
import { roleDescriptions, roleLabels } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { changeRole, createUser, resetPassword, setActive } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Users" };

const roleOrder = ["OWNER", "MANAGER", "DISPATCHER", "ACCOUNTANT", "STORE_KEEPER", "DRIVER"] as const;
const input = "px-3 py-2 text-sm border border-border-color rounded-md bg-white focus:outline-none focus:ring-0";
const smallBtn =
  "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const me = await requireAccess("/settings/users");
  const { ok, error } = await searchParams;
  const [users, freeDrivers] = await Promise.all([
    db.user.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "asc" }], include: { employee: { select: { fullName: true } } } }),
    db.employee.findMany({ where: { role: "DRIVER", status: "ACTIVE", user: null }, orderBy: { fullName: "asc" }, select: { id: true, fullName: true } }),
  ]);

  return (
    <>
      <PageHeader title="Users" subtitle="Who can sign in, and what each role can open" />

      {ok ? (
        <p role="status" className="text-sm text-success bg-success-transparent rounded-md px-3 py-2 mb-3">
          {ok}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-danger bg-danger-transparent rounded-md px-3 py-2 mb-3">
          {error}
        </p>
      ) : null}

      <AddPanel title="Add a user" hint="Give a team member their own sign-in">
        <div>
        <form action={createUser} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-end">
          <input name="name" required placeholder="Full name" aria-label="Full name" className={input} />
          <input name="email" type="email" required placeholder="Email" aria-label="Email" className={input} />
          <select name="role" defaultValue="DISPATCHER" aria-label="Role" className={input}>
            {roleOrder.map((r) => (
              <option key={r} value={r}>
                {roleLabels[r]}
              </option>
            ))}
          </select>
          <select name="employeeId" defaultValue="" aria-label="Driver (for the Driver role)" className={input}>
            <option value="">Driver record (only for the Driver role)…</option>
            {freeDrivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.fullName}
              </option>
            ))}
          </select>
          <input
            name="password"
            type="password"
            required
            minLength={PASSWORD_MIN}
            placeholder={`Password (min ${PASSWORD_MIN})`}
            aria-label="Password"
            autoComplete="new-password"
            className={input}
          />
          <button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer py-2">
            Add user
          </button>
        </form>
        <div className="mt-3 text-[11px] text-default grid gap-0.5">
          {roleOrder.map((r) => (
            <span key={r}>
              <b className="text-title">{roleLabels[r]}:</b> {roleDescriptions[r]}
            </span>
          ))}
        </div>
        </div>
      </AddPanel>

      <div className="bg-white border border-border-color rounded-md p-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-default border-b border-border-color">
                <th className="text-left py-2 px-2 font-semibold text-gray-900">User</th>
                <th className="text-left py-2 px-2 font-semibold text-gray-900">Role</th>
                <th className="text-left py-2 px-2 font-semibold text-gray-900">Last sign-in</th>
                <th className="text-left py-2 px-2 font-semibold text-gray-900">Status</th>
                <th className="text-left py-2 px-2 font-semibold text-gray-900">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-border-color last:border-0 align-top">
                  <td className="py-2.5 px-2 text-xs">
                    <span className="font-semibold text-title">{u.name}</span>
                    {u.id === me.id ? <span className="text-default"> (you)</span> : null}
                    <br />
                    <span className="text-default">{u.email}</span>
                    {u.employee ? <span className="text-default"> · driver {u.employee.fullName}</span> : null}
                  </td>
                  <td className="py-2.5 px-2">
                    <form action={changeRole} className="flex items-center gap-1">
                      <input type="hidden" name="id" value={u.id} />
                      <select
                        name="role"
                        defaultValue={u.role}
                        aria-label={`Role for ${u.name}`}
                        className={`${input} py-1 text-xs`}
                        style={{ minWidth: "8.5rem" }}
                      >
                        {roleOrder.map((r) => (
                          <option key={r} value={r}>
                            {roleLabels[r]}
                          </option>
                        ))}
                      </select>
                      <button type="submit" className={smallBtn}>
                        Save
                      </button>
                    </form>
                  </td>
                  <td className="py-2.5 px-2 text-xs text-default">{u.lastLoginAt ? formatDate(u.lastLoginAt) : "Never"}</td>
                  <td className="py-2.5 px-2">
                    <StatusBadge tone={u.isActive ? "success" : "gray"}>{u.isActive ? "Active" : "Deactivated"}</StatusBadge>
                  </td>
                  <td className="py-2.5 px-2">
                    <div className="flex flex-wrap items-start gap-2">
                      {u.id !== me.id ? (
                        <form action={setActive}>
                          <input type="hidden" name="id" value={u.id} />
                          <input type="hidden" name="active" value={u.isActive ? "false" : "true"} />
                          <ConfirmButton title="Deactivate user?" message="They will be signed out immediately." ask={u.isActive} className={smallBtn}>
                            {u.isActive ? "Deactivate" : "Re-activate"}
                          </ConfirmButton>
                        </form>
                      ) : null}
                      <details>
                        <summary className={smallBtn}>Reset password</summary>
                        <form action={resetPassword} className="flex items-center gap-1 mt-2">
                          <input type="hidden" name="id" value={u.id} />
                          <input
                            name="password"
                            type="password"
                            required
                            minLength={PASSWORD_MIN}
                            placeholder="New password"
                            aria-label={`New password for ${u.name}`}
                            autoComplete="new-password"
                            className={`${input} py-1 text-xs`}
                          />
                          <button type="submit" className={smallBtn}>
                            Set
                          </button>
                        </form>
                      </details>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
