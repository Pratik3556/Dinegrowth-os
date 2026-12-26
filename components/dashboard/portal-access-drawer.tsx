'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Copy, Check, ShieldCheck, Users, X } from 'lucide-react'

export function PortalAccessButton({
  portalName,
  portalUrl,
  roleLabel,
  members,
}: {
  portalName: string
  portalUrl: string
  roleLabel: string
  members: Array<{ id: string; name: string | null; email: string; role: string }>
}) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  function copyLink() {
    navigator.clipboard?.writeText(portalUrl).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="dg-btn dg-btn-outline dg-btn-sm"
      >
        <ShieldCheck className="size-4" aria-hidden="true" />
        Access &amp; staff
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e100f]/45 p-4 backdrop-blur-[2px]">
          <div className="dg-card w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Portal configuration
                </p>
                <h2 className="font-display text-[24px] leading-tight">{portalName} access</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink">
                <X className="size-5" />
              </button>
            </div>

            <div className="grid gap-5 p-5">
              <div>
                <p className="mb-1.5 text-[12px] font-semibold">Direct portal link (for tablets)</p>
                <div className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2">
                  <code className="min-w-0 flex-1 truncate text-[12px] text-ink">{portalUrl}</code>
                  <button
                    type="button"
                    onClick={copyLink}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-[11.5px] font-semibold hover:border-ink"
                  >
                    {copied ? <Check className="size-3 text-[#224d28]" /> : <Copy className="size-3" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold">
                  <Users className="size-3.5 text-muted" />
                  Authorized staff ({members.length})
                </p>
                {members.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-3 text-[12.5px] text-muted">
                    No dedicated {roleLabel.toLowerCase()} accounts added yet. Owners &amp; managers always have access.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#efeae3] rounded-xl border border-line">
                    {members.map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-[13px]">
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-ink">{m.name || m.email}</span>
                          <span className="block truncate text-[11.5px] text-muted">{m.email}</span>
                        </span>
                        <span className="dg-chip bg-paper capitalize">{m.role}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
                <Link href="/dashboard/settings#team" className="dg-btn dg-btn-primary dg-btn-sm">
                  Invite / manage {roleLabel.toLowerCase()}s
                </Link>
                <Link href="/dashboard/settings" className="dg-btn dg-btn-outline dg-btn-sm">
                  Portal &amp; flow settings
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
