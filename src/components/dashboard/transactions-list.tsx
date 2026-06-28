"use client"

import { useState } from "react"
import { ChevronRight } from "lucide-react"
import type { Txn } from "@/lib/types"
import { groupByDay } from "@/lib/aggregations"
import { formatDayHeader, formatTime, inr } from "@/lib/format"
import { displayName } from "@/lib/merchants"
import { platformColor } from "@/lib/platforms"
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"

// A row is expandable when it has line items OR any meta to show.
function hasMeta(t: Txn): boolean {
  return !!(t.restaurant || t.orderId || t.cardEnding || t.upiRef || t.paymentMethod)
}

function isExpandable(t: Txn): boolean {
  return !!(t.items?.length) || hasMeta(t)
}

// Build the single-line meta string: restaurant · Order #orderId · paymentMethod ••cardEnding · ref upiRef
function buildMeta(t: Txn): string {
  const parts: string[] = []
  if (t.restaurant) parts.push(t.restaurant)
  if (t.orderId) parts.push(`Order #${t.orderId}`)
  if (t.paymentMethod) {
    let payment = t.paymentMethod
    if (t.cardEnding) payment += ` ••${t.cardEnding}`
    if (t.upiRef) payment += ` · ref ${t.upiRef}`
    parts.push(payment)
  }
  return parts.join(" · ")
}

export function TransactionsList({ txns }: { txns: Txn[] }) {
  // Track open row IDs; multiple rows can be open simultaneously.
  const [openIds, setOpenIds] = useState<Set<string>>(new Set())

  function toggle(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  if (txns.length === 0) {
    return (
      <Card className="overflow-hidden rounded-xl">
        <div className="py-12 text-center">
          <p className="text-sm text-muted-foreground">No transactions in this range.</p>
        </div>
      </Card>
    )
  }

  const groups = groupByDay(txns)

  return (
    <Card className="overflow-hidden rounded-xl">
      {groups.map((group) => (
        <div key={group.date}>
          {/* ── Sticky day-group header ───────────────────────────── */}
          <div className="sticky top-14 z-10 flex items-center justify-between bg-background/80 px-4 py-2 backdrop-blur border-b border-border">
            <span className="text-sm font-medium text-muted-foreground">
              {formatDayHeader(group.date)}&nbsp;·&nbsp;
              {group.txns.length}&nbsp;{group.txns.length === 1 ? "order" : "orders"}
            </span>
            <span className="font-mono text-sm tabular-nums text-muted-foreground">
              {inr(group.subtotal)}
            </span>
          </div>

          {/* ── Transaction rows ──────────────────────────────────── */}
          {group.txns.map((t) => {
            const expandable = isExpandable(t)
            const isOpen = openIds.has(t.id)
            const time = formatTime(t.time)
            const meta = buildMeta(t)

            return (
              <Collapsible
                key={t.id}
                open={expandable ? isOpen : false}
                onOpenChange={() => expandable && toggle(t.id)}
              >
                {/* ── Row trigger ─────────────────────────────────── */}
                <CollapsibleTrigger
                  className={cn(
                    "flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-accent/40",
                    !expandable && "cursor-default",
                  )}
                >
                  {/* Chevron (expandable) or size-4 spacer */}
                  {expandable ? (
                    <ChevronRight
                      className={cn(
                        "size-4 shrink-0 text-muted-foreground transition-transform",
                        isOpen && "rotate-90",
                      )}
                    />
                  ) : (
                    <span className="size-4 shrink-0" aria-hidden />
                  )}

                  {/* Platform accent dot */}
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: platformColor(t.platform) }}
                  />

                  {/* Platform badge */}
                  <Badge variant="secondary" className="shrink-0 text-xs">
                    {t.platform}
                  </Badge>

                  {/* Merchant / restaurant name */}
                  <span className="text-sm font-medium">{displayName(t)}</span>

                  {/* Amount — pushed to the right */}
                  <span className="ml-auto font-mono text-sm font-semibold tabular-nums">
                    {inr(t.amount)}
                  </span>

                  {/* Time — only rendered when present (card rows); nothing for UPI */}
                  {time && (
                    <span className="text-xs text-muted-foreground tabular-nums">{time}</span>
                  )}
                </CollapsibleTrigger>

                {/* ── Expanded order detail ────────────────────────── */}
                {expandable && (
                  <CollapsibleContent className="px-4 pb-3 pl-11">
                    {/* Line items */}
                    {t.items && t.items.length > 0 && (
                      <div className="flex flex-col gap-1">
                        {t.items.map((item, i) => (
                          <div key={i} className="flex justify-between text-sm">
                            <span className="text-muted-foreground">
                              {item.name}
                              {item.qty > 1 && (
                                <span className="text-muted-foreground"> ×{item.qty}</span>
                              )}
                            </span>
                            <span className="font-mono tabular-nums">{inr(item.price)}</span>
                          </div>
                        ))}
                        <Separator className="my-2" />
                      </div>
                    )}

                    {/* Meta: restaurant · Order #id · paymentMethod ••card · ref upi */}
                    {meta && (
                      <p className="text-xs text-muted-foreground">{meta}</p>
                    )}
                  </CollapsibleContent>
                )}
              </Collapsible>
            )
          })}
        </div>
      ))}
    </Card>
  )
}
