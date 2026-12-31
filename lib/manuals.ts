import type { MemberRole } from '@/lib/db/schema'

export type ManualSection = {
  heading: string
  keywords?: string[]
  steps: string[]
}

export type RoleManual = {
  role: MemberRole
  title: string
  subtitle: string
  portalHref: string
  portalLabel: string
  quickTips: string[]
  sections: ManualSection[]
}

export const QUICK_SEARCH_TOPICS = [
  'UPI QR',
  'Pay bill',
  'Reset QR',
  'Cancel order',
  'Table PIN',
  'Thermal bill',
  'Paid bill refund',
  '86 stock',
  'Split tender',
  '3D Floor Map',
  'Review portal',
] as const

export const ROLE_MANUALS: Record<MemberRole, RoleManual> = {
  owner: {
    role: 'owner',
    title: 'Owner User Manual',
    subtitle: 'Step-by-step guide for setup, floor control, staff, orders, billing, QR codes, and finances.',
    portalHref: '/dashboard',
    portalLabel: 'Owner Home',
    quickTips: [
      'Share the live 4-digit Table PIN with waiters, hosts, and managers before service — it rotates automatically every 4 hours.',
      'Use Links in the sidebar anytime to copy your public menu, dine-in hub, booking link, review link, or any table QR URL.',
      'Turn any portal (Bookings, Waiter Portal, Kitchen KDS, Vouchers) on or off and pick your order path in Settings → Brand Studio.',
      'Use the Sun/Moon icon in the top bar for quick Light or Dark mode, or pick Light, Matte Dark, Matte Black, colors & fonts in Settings → Appearance.',
    ],
    sections: [
      {
        heading: '1. Brand, Themes & Portal Setup',
        keywords: ['logo', 'cover', 'theme', 'social', 'settings', 'dark mode', 'matte black', 'font'],
        steps: [
          'Open Settings and upload your mandatory restaurant logo and cover photo (used on your public page and table PIN screen).',
          'Under Dashboard appearance, choose Light, Matte Dark, Matte Black, or System, plus surface palette, accent colour, font, and corner shape.',
          'Under Brand Studio, pick your public menu theme for diners, add social media links, and save.',
          'Choose your order flow: Waiter verifies first (recommended), Direct to kitchen, or Waiter-only ordering.',
        ],
      },
      {
        heading: '2. Menu, Modifiers & Daily Stock (Auto-86)',
        keywords: ['menu', 'dishes', 'station', 'add-ons', 'modifiers', 'jain', 'stock', 'sold out', '86'],
        steps: [
          'Open Menu, create categories, and assign each category to a station (Kitchen, Tandoor, Bar, Bakery, or Dessert).',
          'Optionally set day-of-week and time-window availability (for example Breakfast 8–11 AM only).',
          'Add optional modifier/add-on groups (size, spice, toppings) with price adjustments — diners & waiters pick them automatically.',
          'Set a Daily stock limit on limited dishes. Stock drops automatically as orders are placed and marks the dish sold out at 0.',
        ],
      },
      {
        heading: '3. QR Studio, Table Creation & Bulk Export',
        keywords: ['qr', 'zip', 'email', 'bulk', 'poster', 'design', 'save', 'table'],
        steps: [
          'Open QR Studio → Tables & QRs to add single or batch tables (e.g. T1–T12) inside any zone.',
          'Open QR Designer to customize colors, dot patterns, eye styles, gradients, logo, headline, Wi-Fi info, and poster template with instant live preview.',
          'Click Save Design to save your design preferences (you will be warned if leaving with unsaved changes).',
          'Open Bulk Export to download all selected table QRs one-by-one, as a single ZIP file, or send a download kit via email.',
        ],
      },
      {
        heading: '4. 3D Floor Map, Fullscreen Command Center & Zones',
        keywords: ['floor', '3d', 'fullscreen', 'command', 'kitchen pass', 'zone', 'delete zone', 'decor', 'courtyard', 'bistro', 'lounge', 'sky', 'ist', 'qr mode', 'order', 'activity', 'runner'],
        steps: [
          'Open Floor Map to view all tables in real-time with seated guests, plates, status icons (Bill, Food Ready, Confirm, Seated), automatic IST Day/Sunset/Night sky, and the live 3D Kitchen Pass.',
          'Watch live moving visuals right on the map: orange tickets arc from tables to the Kitchen Pass, steam rises while dishes cook, green-tray runners carry ready food to the table, and waiters walk to attend pings or pending QR orders.',
          'Tap Fullscreen in the top toolbar to run end-to-end service from one screen: view the rotating 4-digit Table PIN, ring/mute the bell, punch new orders (+ Order), manage Kitchen Pass tickets & 86 stock, watch live Activity & pings, settle bills with UPI/Cash/Card, and switch Review QR / Reset QR without leaving the floor.',
          'Click the 3D Kitchen Pass (or the Kitchen button) anytime to toggle live station tickets and 86 stock. Click + Zone or Design & Decor to add areas or apply a Courtyard, Bistro, or Lounge layout preset.',
          'To delete a zone, first move or remove every table in that zone, then click the trash icon on the zone pill inside Design & Decor.',
        ],
      },
      {
        heading: '5. Team, Roles, Shifts & Working Hours',
        keywords: ['staff', 'team', 'invite', 'role', 'waiter', 'kitchen', 'host', 'shift', 'break', 'hours'],
        steps: [
          'Open My Staff to invite members, assign roles (Owner, Manager, Host, Waiter, Kitchen), review the Roles Matrix, and inspect recent shifts.',
          'Invited staff sign in with a passwordless one-time verification code sent to their email.',
          'Staff who tap Take break automatically stop receiving new order assignments until they tap Resume shift.',
          'Track live active hours and deducted break time in Shifts & Hours.',
        ],
      },
      {
        heading: '6. Order History, Exceptions & Paid Bill Refunds',
        keywords: ['cancel', 'void', 'exception', 'audit', 'history', 'refund', 'adjustment', 'paid bill', 'locked', 'waste', 'stock restore'],
        steps: [
          'Open Order History to see every order created, cancelled, voided, edited, or paid — with staff name, role, IST time, and reason.',
          'Cancellations after kitchen prep starts require Owner or Manager approval and a mandatory reason.',
          'Unprepared cancelled items restore daily stock once (never doubled); prepared or wasted dishes are marked as waste and never restocked.',
          'Paid bills are locked and cannot be edited silently. Click Record Paid Bill Adjustment in Order History to log a refund, reversal, or correction.',
        ],
      },
      {
        heading: '7. Finances, GST & Billing',
        keywords: ['finance', 'revenue', 'expense', 'profit', 'gst', 'thermal', 'print', 'invoice', 'plan'],
        steps: [
          'Open Finances to view dine-in revenue, GST collected, payment-mode split (UPI/Cash/Card), manual expenses/income, and net profit after bill adjustments.',
          'Table bills & KOTs print cleanly on 80mm thermal printers in crisp black-on-white regardless of Light, Matte Dark, or Matte Black mode.',
          'Manage your DineGrowth plan, GSTIN, and invoice details under Billing.',
        ],
      },
      {
        heading: '8. UPI Merchant QR & Payment Integrations',
        keywords: ['upi', 'payment', 'qr', 'gpay', 'phonepe', 'paytm', 'bhim', 'amazon pay', 'cred', 'split', 'fallback', 'razorpay'],
        steps: [
          'Open Payments to upload your existing merchant UPI QR (Google Pay, PhonePe, Paytm, BharatPe, or bank QR). Details are read privately right in your browser.',
          'Verify the detected UPI ID and merchant display name, tick the confirmation box, and click Save payment configuration (all other gateways are marked Coming soon).',
          'When staff attends a bill request (or clicks Send Payment QR on the Bill page), the table QR automatically displays the exact amount QR plus a bottom-sheet UPI app picker (Google Pay, PhonePe, Paytm, BHIM, Amazon Pay, CRED).',
          'Guests who go back to browse the menu or orders can tap Pay now / Pay bill anytime on Home, the active order card, or Profile.',
          'When staff confirms receipt and marks the bill Paid (single mode or split UPI/Cash/Card tender), the table QR switches to the 5-minute Review portal before resetting for the next guests.',
        ],
      },
    ],
  },
  manager: {
    role: 'manager',
    title: 'Manager User Manual',
    subtitle: 'Run daily service, handle post-prep voids, manage stock, reset table QRs, and track staff shifts.',
    portalHref: '/dashboard',
    portalLabel: 'Manager Home',
    quickTips: [
      'Keep your 4-digit Table PIN badge handy — it matches Waiter and Host portals and rotates every 4 hours.',
      'During rush hour, check Shifts & Hours to make sure at least one floor staff member is clocked in (not on break) so QR ordering stays open.',
      'Paid bills are locked for safety — always record refunds or reversals through Order History.',
    ],
    sections: [
      {
        heading: '1. Before Service Checklist',
        keywords: ['before', 'shift', 'clock in', 'bookings', 'stock', '86', 'checklist'],
        steps: [
          'Clock in using the shift bar at the top of Waiter Portal, Kitchen KDS, Bookings, or Shifts & Hours.',
          'Check Bookings for today’s confirmed tables and reply to new private dining enquiries.',
          'Check Menu or Kitchen 86 Stock and mark any unavailable dishes sold out before guests scan QRs.',
        ],
      },
      {
        heading: '2. During Service Monitoring',
        keywords: ['waiter', 'kitchen', 'kds', 'bell', 'urgent', 'floor', 'delay'],
        steps: [
          'Use Waiter Portal to clear urgent items at the top: Food Ready, Table Pings, and Orders Awaiting Confirmation.',
          'Use Kitchen KDS to watch aging tickets (green under 10m, amber 10–19m, red 20m+).',
          'Use Floor Map to see live occupancy, open bills, seated guests, and tables requesting bills.',
        ],
      },
      {
        heading: '3. Post-Prep Voids, Cancellations & Refunds',
        keywords: ['cancel', 'void', 'reason', 'waste', 'refund', 'adjustment', 'paid bill', 'locked', 'exception', 'history'],
        steps: [
          'To cancel an order before prep, click Cancel, pick a reason from the dropdown (or choose Other to type a note), and confirm.',
          'To void an order after kitchen prep has started (preparing/ready/served), choose the dropdown reason and check Mark prepared items as waste so cooked food is not returned to stock.',
          'Once a bill is marked Paid, it cannot be changed directly. Go to Order History → Record Paid Bill Adjustment to log a refund or reversal with a required reason.',
        ],
      },
      {
        heading: '4. Table QR Review Mode & Manual Reset',
        keywords: ['qr', 'review', 'reset qr', '5 min', '5 minutes', 'switch qr'],
        steps: [
          'Right after a bill is marked Paid, that table’s QR opens the Review portal automatically for 5 minutes, then auto-resets to Dine-in Ordering.',
          'To switch a paid table back immediately (for the next guests), tap Reset QR on its card in Waiter Portal, Floor Map, or the paid bill screen.',
          'To keep a free table on Review mode manually, tap Review QR. QR mode stays locked while a table has an unpaid bill.',
        ],
      },
      {
        heading: '5. After Service & Reviews',
        keywords: ['close', 'reviews', 'feedback', 'low rating', 'digest'],
        steps: [
          'Make sure all served tables are marked Paid so tables release cleanly for the next shift.',
          'Open Order History to review the day’s cancellations, voids, edits, and adjustments.',
          'Open Reviews to follow up privately with any guest who left a 1–3 star rating.',
        ],
      },
    ],
  },
  waiter: {
    role: 'waiter',
    title: 'Waiter Portal Manual',
    subtitle: 'Clock in, share the Table PIN, verify QR orders, cancel with reason dropdown, settle bills, and reset table QRs.',
    portalHref: '/dashboard/waiter',
    portalLabel: 'Open Waiter Portal',
    quickTips: [
      'Tap anywhere on the screen (or click the Bell button) once at shift start so your tablet allows audio alerts.',
      'Only share the 4-digit Table PIN with seated guests — it matches Host and Manager screens and rotates every 4 hours.',
      'Going on break? Tap Take break so new orders skip you automatically until you tap Resume shift.',
    ],
    sections: [
      {
        heading: '1. Start Shift & Take Breaks',
        keywords: ['shift', 'clock in', 'break', 'resume', 'end shift', 'hours'],
        steps: [
          'Open Waiter Portal and tap Clock in. Note: QR ordering requires at least one staff member actively clocked in.',
          'Tap Take break when stepping away — your bell pauses and new QR orders route to another available waiter or host.',
          'Tap Resume shift when returning, and End shift when finishing so your hours are tracked accurately.',
        ],
      },
      {
        heading: '2. Helping Guests Order via Table QR',
        keywords: ['pin', 'qr', 'scan', 'guest', 'history', 'track', 'same table'],
        steps: [
          'When a guest scans the table QR, they see your restaurant logo/cover and a 4-digit dining PIN prompt.',
          'Share the live 4-digit PIN shown in the badge at the top of your Waiter Portal.',
          'Once entered, their order arrives in Awaiting verification and the bell rings continuously until handled.',
          'Guests use the 4-tab mobile menu (Home, Menu, Cart, Profile). Their saved visit history stays private to the phone used to place the order — nobody can look up another guest’s orders by phone number.',
        ],
      },
      {
        heading: '3. Approving, Serving & Cancelling Orders',
        keywords: ['approve', 'cancel', 'reason', 'dropdown', 'other', 'serve', 'ready', 'bell'],
        steps: [
          'Verify quantities, add-ons, Jain preferences, and table number with the guest.',
          'Tap Approve → Kitchen to send the ticket to the kitchen display (stops waiter bell, rings kitchen bell).',
          'Need to cancel? Tap Cancel, choose a reason from the dropdown (choose Other only if you need to type a custom note), and tap Confirm cancel. The guest’s phone updates immediately with the reason.',
          'Note: Once cooking starts, only a Manager or Owner can void the order.',
          'When dishes appear in Food Ready, serve the table and tap Mark served.',
        ],
      },
      {
        heading: '4. Billing, Thermal Printing & Resetting Table QR',
        keywords: ['bill', 'paid', 'thermal', 'print', 'discount', 'tip', 'split', 'review', 'reset qr', '5 min'],
        steps: [
          'Tap Bill on a reserved table to view the 80mm thermal-ready receipt (always prints crisp black-on-white even in dark mode).',
          'Before closing, apply any Discount, Tip, or Split count and tap Apply Discount / Tip / Split.',
          'When you mark a bill request attended (or tap Send Payment QR on the Bill page), the guest’s table QR automatically switches to the UPI QR & app-picker payment screen. If they return to the menu, Pay bill remains available on Home until payment is confirmed.',
          'You can only tap Mark Paid after ALL non-cancelled orders for that table are served. Use Single mode (UPI / Cash / Card) or Split tender when guests pay across multiple methods.',
          'Once marked Paid, the guest’s browser automatically redirects to your Review portal, and that table’s QR acts as a Review QR for 5 minutes before resetting automatically.',
          'If new guests sit right away, tap Reset QR directly on the table card in the Waiter Portal Live Floor Map (or on the bill page) to reopen ordering immediately.',
        ],
      },
      {
        heading: '5. Walk-In Orders & Table Pings',
        keywords: ['walk-in', 'manual', 'new order', 'call waiter', 'water', 'assistance', 'ping'],
        steps: [
          'Tap New table order (or tap any Available table in the Live Floor Map) to punch an order directly to the kitchen.',
          'When a guest taps Call waiter, Water, or Bill on their phone, resolve it by tapping Done on the urgent alert card.',
        ],
      },
    ],
  },
  kitchen: {
    role: 'kitchen',
    title: 'Kitchen Display (KDS) Manual',
    subtitle: 'Run station queues, stop the ticket bell, check off items, print KOTs, and update live 86 stock.',
    portalHref: '/dashboard/kitchen',
    portalLabel: 'Open Kitchen KDS',
    quickTips: [
      'Tap fullscreen in the top right for a clean wall-mounted tablet display.',
      'Tap once anywhere (or toggle the speaker icon) so the ticket bell sounds when new approved orders arrive.',
      'Use Take break when stepping away so alerts pause while your shift hours stay accurate.',
    ],
    sections: [
      {
        heading: '1. Shifts & Station Filtering',
        keywords: ['shift', 'clock in', 'station', 'tandoor', 'bar', 'bakery', 'dessert'],
        steps: [
          'Tap Clock in at the start of your shift to record working hours.',
          'Select your station pill (All stations, Kitchen, Tandoor, Bar, Bakery, or Dessert) to show only your tickets.',
        ],
      },
      {
        heading: '2. Starting & Completing Tickets',
        keywords: ['bell', 'start preparing', 'ready', 'timer', 'jain', 'modifiers', 'notes', 'print', 'kot'],
        steps: [
          'When a waiter approves an order (or in Direct-to-Kitchen mode), the ticket lands in Queued and the bell rings continuously.',
          'Tap Start preparing to silence the bell and move the ticket into Preparing.',
          'Watch timers closely: green (<10m), amber (10–19m), red (20m+).',
          'Check JAIN badges, selected add-ons/modifiers, and amber guest notes carefully.',
          'Check off individual dishes as they finish, then tap Mark ready for pickup — waiters are notified instantly.',
          'Note: Only Owner/Manager can void an order once preparation begins.',
        ],
      },
      {
        heading: '3. Live Stock & 86 Out-of-Stock Controls',
        keywords: ['86', 'stock', 'sold out', 'refill', 'out of stock', 'unavailable'],
        steps: [
          'Open 86 Stock in the top bar whenever ingredients run low.',
          'Use the − / + buttons to adjust remaining daily portions, or toggle Sold out (86) directly.',
          'When stock hits 0, the item automatically hides from ordering on all guest QR menus.',
          'When restocked, toggle it back on (or raise stock above 0) to restore it immediately.',
        ],
      },
    ],
  },
  host: {
    role: 'host',
    title: 'Host Stand Manual',
    subtitle: 'Manage tonight’s reservations, share the Table PIN, handle enquiries, and redeem vouchers.',
    portalHref: '/dashboard/bookings',
    portalLabel: 'Open Host Stand',
    quickTips: [
      'Your Table PIN badge matches Waiter and Manager portals — share it only with seated guests ordering via QR.',
      'Open Links anytime to copy your public menu, booking link, or review link for callers.',
      'Remember: WhatsApp automated messaging is coming soon — follow up on enquiries by phone call or email for now.',
    ],
    sections: [
      {
        heading: '1. Shifts & Tonight’s Reservations',
        keywords: ['shift', 'clock in', 'break', 'booking', 'seat', 'complete', 'no-show'],
        steps: [
          'Tap Clock in at shift start and Take break when handing off the host desk.',
          'When a reserved party arrives, tap Seat guests. Tap Complete visit once they finish dining.',
          'If a party does not arrive, mark No-show (you can revert it if they turn up late).',
        ],
      },
      {
        heading: '2. Private Dining & Event Enquiries',
        keywords: ['enquiry', 'catering', 'private dining', 'call', 'email'],
        steps: [
          'Open Enquiries inside Bookings to view new group, catering, or private dining requests.',
          'Call or email the guest directly to confirm details, then update status to Contacted or Closed.',
        ],
      },
      {
        heading: '3. Redeeming Single-Use Vouchers',
        keywords: ['voucher', 'code', 'redeem', 'discount', 'duplicate'],
        steps: [
          'Open Vouchers in the sidebar and enter the guest’s voucher code (e.g. DG-XXXX).',
          'Tap Verify & Redeem — each voucher belongs to your outlet and can only be redeemed once.',
        ],
      },
    ],
  },
}

export const SHARED_TROUBLESHOOTING: Array<{
  problem: string
  keywords: string[]
  roles: MemberRole[]
  steps: string[]
}> = [
  {
    problem: 'Guest scanned table QR and sees the Review page instead of the Menu',
    keywords: ['review', 'reset qr', '5 min', 'qr mode', 'wrong page', 'redirect'],
    roles: ['owner', 'manager', 'waiter', 'host'],
    steps: [
      'This happens automatically for 5 minutes after a table bill is marked Paid (or if a staff member manually switched that free table to Review QR).',
      'Open Waiter Portal → Live Floor Map (or Floor Map → click the free table) and tap Reset QR.',
      'Re-scan the table QR — it immediately opens Dine-in Ordering again.',
    ],
  },
  {
    problem: 'Cannot click "Reset QR" or "Review QR" on a table',
    keywords: ['locked', 'unpaid', 'reset qr', 'cannot change qr', '409'],
    roles: ['owner', 'manager', 'waiter', 'host'],
    steps: [
      'Table QR mode is strictly locked to Ordering while the table has an unpaid bill.',
      'Finish serving all orders for that table, open its bill, and tap Mark Paid first.',
      'Once paid, the Reset QR / Review QR buttons unlock immediately.',
    ],
  },
  {
    problem: 'Cannot tap "Mark Paid" on a table bill',
    keywords: ['mark paid', 'blocked', 'cannot close', 'incomplete', 'serve first'],
    roles: ['owner', 'manager', 'waiter'],
    steps: [
      'Every non-cancelled order for that table must be marked Served before the bill can be closed.',
      'Check Waiter Portal and Kitchen KDS for any pending, cooking, or ready order on that table.',
      'Either serve those orders (or cancel them with a reason) — then Mark Paid unlocks.',
    ],
  },
  {
    problem: 'Guest says "Online table ordering is paused" after entering PIN',
    keywords: ['paused', 'shift', 'no staff', 'clock in', 'break'],
    roles: ['owner', 'manager', 'waiter', 'host'],
    steps: [
      'For smooth service, QR ordering pauses whenever zero floor staff are actively clocked in.',
      'Have at least one Waiter, Host, Manager, or Owner tap Clock in (and make sure they are not on break).',
      'Ask the guest to tap Place Order again — it works immediately.',
    ],
  },
  {
    problem: 'Guest cannot enter PIN or says PIN is invalid',
    keywords: ['pin', 'invalid', '4 digit', 'expired', 'rotate'],
    roles: ['owner', 'manager', 'waiter', 'host'],
    steps: [
      'Check the live 4-digit PIN badge at the top of Waiter Portal, Bookings, or Manager Home.',
      'The PIN rotates automatically every 4 hours — share the current code displayed right now.',
    ],
  },
  {
    problem: 'Bill looks black on screen in Dark Mode or prints poorly on thermal printer',
    keywords: ['bill', 'black', 'dark mode', 'matte black', 'thermal', 'print', '80mm'],
    roles: ['owner', 'manager', 'waiter', 'kitchen'],
    steps: [
      'Refresh the page to load the latest update — bills and KOTs always stay crisp black-on-white even in Matte Dark and Matte Black modes.',
      'When printing, select your 80mm thermal printer, disable headers/footers, and set margins to None.',
    ],
  },
  {
    problem: 'Need to refund or fix an already-paid (closed) bill',
    keywords: ['refund', 'reversal', 'paid bill', 'locked', 'mistake', 'discount'],
    roles: ['owner', 'manager'],
    steps: [
      'Paid bills are permanently locked to protect revenue records.',
      'Open Order History → click Record Paid Bill Adjustment, choose the closed table bill, pick Refund/Reversal/Correction, enter amount & reason, and save.',
      'The adjustment is automatically recorded in Order History and reflected in Finances.',
    ],
  },
  {
    problem: 'Cannot delete a zone on the 3D Floor Map',
    keywords: ['zone', 'delete', 'floor map', '3d', 'remove zone'],
    roles: ['owner', 'manager'],
    steps: [
      'A zone can only be deleted when it has 0 tables (and at least one zone must always remain).',
      'Click Design & Decor, select each table in that zone, reassign it to another zone (or delete it if unoccupied), save, and then click the trash icon on the zone pill.',
    ],
  },
  {
    problem: 'Waiter gets an error trying to cancel an order',
    keywords: ['cancel', 'void', 'manager approval', 'post-prep', 'forbidden', '403'],
    roles: ['owner', 'manager', 'waiter', 'kitchen'],
    steps: [
      'Waiters can cancel orders before cooking starts by picking a reason from the dropdown.',
      'Once Kitchen taps Start preparing, cancelling/voiding requires an Owner or Manager (who can also mark prepared food as waste so it does not restock).',
    ],
  },
  {
    problem: 'Guest says "Pay bill" is not visible on their QR menu',
    keywords: ['pay bill', 'upi', 'payment qr', 'qr not showing', 'pay now', 'home'],
    roles: ['owner', 'manager', 'waiter', 'host'],
    steps: [
      'First confirm UPI Merchant QR is enabled and saved inside Payments.',
      'The Pay bill option only appears after staff marks the table’s bill request as Done / attended — or taps Send Payment QR on the Bill page.',
      'Once enabled, the guest sees the UPI QR immediately and can reopen it anytime from Home (Pay now / Pay bill), their active order card, or Profile.',
    ],
  },
  {
    problem: 'Guest cannot look up older orders by typing their phone number',
    keywords: ['history', 'older orders', 'phone', 'lookup', 'privacy'],
    roles: ['owner', 'manager', 'waiter', 'host'],
    steps: [
      'For guest privacy, nobody can load order history by typing a phone number in the QR app.',
      'Each guest’s Profile → Older orders automatically shows only orders genuinely placed from that same phone.',
    ],
  },
  {
    problem: 'Bell is not ringing on Waiter or Kitchen tablet',
    keywords: ['bell', 'sound', 'audio', 'mute', 'ring', 'silent'],
    roles: ['owner', 'manager', 'waiter', 'kitchen'],
    steps: [
      'Browsers mute audio until the screen is tapped once after opening the page.',
      'Tap anywhere on the portal (or toggle the speaker icon at the top to Bell on) and ensure tablet volume is up.',
      'Make sure your staff status is Active (not On break).',
    ],
  },
]
