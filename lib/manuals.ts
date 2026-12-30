import type { MemberRole } from '@/lib/db/schema'

export type RoleManual = {
  role: MemberRole
  title: string
  subtitle: string
  portalHref: string
  portalLabel: string
  quickTips: string[]
  sections: Array<{
    heading: string
    steps: string[]
  }>
}

export const ROLE_MANUALS: Record<MemberRole, RoleManual> = {
  owner: {
    role: 'owner',
    title: 'Owner User Manual',
    subtitle: 'Complete control over brand, portals, team, working hours, QR studio, and billing.',
    portalHref: '/dashboard',
    portalLabel: 'Owner Home',
    quickTips: [
      'Share the live 4-digit Table PIN with waiters, hosts, and floor managers at the start of service — it rotates every 4 hours with zero DB storage.',
      'Use the Links tab anytime to grab public menu URLs, booking links, portal links, and unique table QR URLs.',
      'Toggle any portal (Bookings, Waiter Portal, Kitchen KDS, Vouchers) or customize your ordering path in Settings → Brand Studio.',
    ],
    sections: [
      {
        heading: '1. Brand & Restaurant Setup',
        steps: [
          'Go to Settings to upload your mandatory logo and cover banner — both appear on your public page /r/<slug>.',
          'Pick one of the 6 website themes, customize accent colors, add social media links, and save.',
          'Add your menu categories & items under Menu. Assign each category to its kitchen station (Kitchen, Tandoor, Bar, Bakery, Dessert).',
        ],
      },
      {
        heading: '2. Generate Unique Table QR Codes',
        steps: [
          'Open QR Studio → Bulk Table QR Generator.',
          'Enter a range (e.g. T1–T12) or custom list (e.g. Rooftop 1, Patio 2) and choose a zone.',
          'Download all as a single ZIP, send a 7-day link to your printer via email, or download individual QR SVGs and posters.',
          'Every table QR uses a unique code URL (/r/<slug>/dine-<code>) protected by your rotating 4-digit Table PIN.',
        ],
      },
      {
        heading: '3. Team, Access & Working Hours',
        steps: [
          'Invite staff from Settings → Team & roles (or click Access & staff directly inside Waiter Portal / Kitchen KDS).',
          'Each role signs in with a passwordless one-time email code sent via Brevo.',
          'Track live shifts, breaks, today’s hours, and 7-day working totals in Shifts & Hours. Break time is automatically deducted.',
        ],
      },
      {
        heading: '4. Billing & Growth',
        steps: [
          'Update your GSTIN and invoice email in Billing.',
          'Use Analytics to inspect channel conversions and Reviews to follow up privately on 1–3 star ratings.',
        ],
      },
    ],
  },
  manager: {
    role: 'manager',
    title: 'Manager User Manual',
    subtitle: 'Run daily floor operations, supervise staff breaks, manage menu stock, and monitor service.',
    portalHref: '/dashboard',
    portalLabel: 'Manager Home',
    quickTips: [
      'Always keep your Table PIN handy so hosts and waiters can unlock guest table ordering quickly.',
      'Check Shifts & Hours during rush hour to verify who is actively on shift vs on break.',
    ],
    sections: [
      {
        heading: '1. Before Service',
        steps: [
          'Clock in from Shifts & Hours or the top bar of Bookings / Waiter / Kitchen portals.',
          'Confirm all today’s bookings in Bookings and reply to open private dining enquiries.',
          'Check menu availability (86 any out-of-stock dishes before guests scan table QRs).',
        ],
      },
      {
        heading: '2. During Service',
        steps: [
          'Monitor Waiter Portal for any orders waiting too long for verification or unresolved table pings.',
          'Monitor Kitchen KDS for delayed tickets (yellow at 10m+, red at 20m+).',
          'Verify staff taking breaks click Take break so new orders automatically skip them.',
        ],
      },
      {
        heading: '3. After Service & Order Exceptions',
        steps: [
          'Ensure open served tables are marked Paid so bills lock and tables free cleanly.',
          'Open Order History to review every cancellation, post-prep void, item edit, stock restoration vs waste entry, and paid-bill adjustment.',
          'Paid bills are locked and cannot be edited silently — use Record Paid Bill Adjustment with a clear reason.',
          'Check Reviews for any private low-rating feedback and call guests back promptly.',
        ],
      },
    ],
  },
  waiter: {
    role: 'waiter',
    title: 'Waiter Portal Manual',
    subtitle: 'Clock in, verify guest QR orders, silence the bell, serve ready dishes, and take breaks cleanly.',
    portalHref: '/dashboard/waiter',
    portalLabel: 'Open Waiter Portal',
    quickTips: [
      'Tap anywhere on the screen (or click Bell on) once when starting your shift so your tablet allows the ringing bell.',
      'Never share your Table PIN outside the restaurant — guests inside ask you for the 4-digit PIN shown at the top of your portal.',
      'Going for lunch or tea? Tap Take break! Your bell pauses and no new orders are assigned to you until you resume.',
    ],
    sections: [
      {
        heading: '1. Start & End Your Shift',
        steps: [
          'Open Waiter Portal and click Clock in at the top.',
          'Tap Take break when stepping away — new QR orders will automatically route to other active waiters.',
          'Tap Resume shift when back on the floor, and End shift when signing off so your working hours are recorded accurately.',
        ],
      },
      {
        heading: '2. Helping Guests Order via Table QR',
        steps: [
          'When a guest scans the table QR, they see a PIN prompt asking for the 4-digit dining code.',
          'Give them the live 4-digit PIN displayed in the badge at the top of your portal (it matches Host and Manager screens).',
          'Once verified, their order lands in Awaiting verification and the bell rings continuously every 4 seconds.',
        ],
      },
      {
        heading: '3. Verifying & Serving Orders',
        steps: [
          'Double-check quantities, Jain notes, and table number with the guest.',
          'Tap Approve → Kitchen to send it straight to the kitchen screen (stops the waiter bell and rings the kitchen bell).',
          'If a guest changed their mind, tap Cancel so it does not cook.',
          'When dishes appear under Ready at kitchen pass, deliver them and tap Mark served.',
          'Tap Bill to print/share the receipt and Close once paid.',
        ],
      },
      {
        heading: '4. Walk-In / Manual Orders & Pings',
        steps: [
          'Tap New table order (or click a table in Tables overview) to punch an order directly to the kitchen.',
          'When a guest taps Call waiter, Water, or Bill on their phone, resolve it by tapping Done on the alert card.',
        ],
      },
    ],
  },
  kitchen: {
    role: 'kitchen',
    title: 'Kitchen Display (KDS) Manual',
    subtitle: 'Manage station queues, silence the ticket bell, check off prepared items, and 86 sold-out dishes.',
    portalHref: '/dashboard/kitchen',
    portalLabel: 'Open Kitchen KDS',
    quickTips: [
      'Click the fullscreen icon in the top right for a clean tablet wall display.',
      'Tap anywhere once (or click the speaker icon) so the ticket bell sounds when waiters approve new orders.',
      'Use Take break when stepping out so your screen pauses alerts while tracking accurate working hours.',
    ],
    sections: [
      {
        heading: '1. Station Filtering & Shifts',
        steps: [
          'Tap Clock in at the start of your shift to log working hours.',
          'Select your station pill at the top (All stations, Kitchen, Tandoor, Bar, Bakery, Dessert) to focus only on your dishes.',
        ],
      },
      {
        heading: '2. Handling Incoming Tickets',
        steps: [
          'When a waiter approves an order, it appears in Queued and the kitchen bell rings every 4 seconds.',
          'Tap Start preparing to move the ticket to Preparing and stop the bell.',
          'Timer badges change color automatically: green (<10m), amber (10–19m), red (20m+).',
        ],
      },
      {
        heading: '3. Marking Items & Dispatching',
        steps: [
          'Watch carefully for highlighted JAIN badges and amber kitchen notes.',
          'Check off individual dishes as they finish cooking.',
          'Tap Mark ready for pickup once complete — the order immediately appears on the Waiter Portal for service.',
        ],
      },
      {
        heading: '4. 86 Out-of-Stock Control',
        steps: [
          'If an ingredient runs out, tap 86 Stock in the top bar.',
          'Toggle the item to Sold out (86) — guests scanning the QR menu will immediately see it unavailable.',
        ],
      },
    ],
  },
  host: {
    role: 'host',
    title: 'Host Stand Manual',
    subtitle: 'Greet diners, seat reservations, share the Table PIN, handle enquiries, and redeem vouchers.',
    portalHref: '/dashboard/bookings',
    portalLabel: 'Open Host Stand',
    quickTips: [
      'The Table PIN badge at the top matches Waiter and Manager portals — share it with seated guests who ask to order from the QR menu.',
      'Use the Links tab if you ever need to send the public menu, booking page, or review link to a caller.',
    ],
    sections: [
      {
        heading: '1. Running Tonight’s Book',
        steps: [
          'Clock in using the shift bar at the top and click Take break when handing off the desk.',
          'As guests arrive, tap Seat guests. When they finish dining, tap Complete visit so guest history updates.',
          'If a party does not arrive, tap No-show (you can undo it if they arrive late).',
        ],
      },
      {
        heading: '2. Enquiries & Follow-ups',
        steps: [
          'Open the Enquiries tab for private dining and catering requests.',
          'Use Reply on WhatsApp or call the guest directly, then mark the enquiry Contacted or Closed.',
        ],
      },
      {
        heading: '3. Redeeming Vouchers',
        steps: [
          'Open Vouchers in the sidebar, enter the guest’s code (e.g. DG-XXXX), and verify it belongs to this outlet.',
          'Each voucher can only be redeemed once — the system automatically prevents duplicate use.',
        ],
      },
    ],
  },
}
