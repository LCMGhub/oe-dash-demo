/**
 * Synthetic Slate contact rows for the public demo (no Domo).
 */
(function (global) {
  "use strict";

  var clients = ["Cal Poly Humboldt", "WPUNJ", "Riverside College"];

  function row(ref, name, date, phone, outcome, notes, partition, apps, transcripts, deposits) {
    return {
      Reference: ref,
      Name: name,
      "Date of Contact": date,
      "Phone Number": phone,
      Outcome: outcome,
      Notes: notes,
      "Client partition": partition,
      Applications: apps,
      Transcripts: transcripts,
      Deposits: deposits,
    };
  }

  var rows = [
    row("SL-1001", "Jordan Lee", "2026-04-06", "555-0101", "Connected", "Spoke about application timeline.", clients[0], 1, 0, 0),
    row("SL-1002", "Morgan Ellis", "2026-04-06", "555-0102", "Voicemail", "Left VM regarding visit weekend.", clients[0], 0, 0, 0),
    row("SL-1003", "Alex Kim", "2026-04-07", "555-0103", "No answer", "No dial — busy signal.", clients[0], 0, 0, 0),
    row("SL-1004", "Taylor Brooks", "2026-04-07", "555-0104", "Connected", "Answered questions on financial aid.", clients[0], 1, 1, 0),
    row("SL-1005", "Casey Nguyen", "2026-04-08", "555-0105", "Connected", "Scheduled campus tour.", clients[0], 0, 0, 0),
    row("SL-1006", "Riley Shaw", "2026-04-08", "555-0106", "Voicemail", "VM", clients[0], 0, 0, 0),
    row("SL-1007", "Jamie Ortiz", "2026-04-09", "555-0107", "Connected", "Discussed deposit deadline.", clients[0], 1, 1, 1),
    row("SL-1008", "Quinn Patel", "2026-04-09", "555-0108", "No answer", "Unable to reach.", clients[0], 0, 0, 0),
    row("SL-1009", "Avery Cole", "2026-04-10", "555-0109", "Connected", "Interested in nursing program.", clients[0], 1, 0, 0),
    row("SL-1010", "Drew Martin", "2026-04-10", "555-0110", "Voicemail", "Left message on answering machine.", clients[0], 0, 0, 0),
    row("SL-1011", "Sam Rivera", "2026-04-11", "555-0111", "Connected", "Confirmed transcript receipt.", clients[0], 0, 1, 0),
    row("SL-1012", "Chris Bell", "2026-04-11", "555-0112", "Connected", "Hung up after brief intro — follow up email sent.", clients[0], 0, 0, 0),
    row("SL-2001", "Priya Shah", "2026-04-06", "555-0201", "Connected", "Spoke with parent about deadlines.", clients[1], 1, 0, 0),
    row("SL-2002", "Noah Green", "2026-04-07", "555-0202", "Voicemail", "Left VM for callback.", clients[1], 0, 0, 0),
    row("SL-2003", "Emma Walsh", "2026-04-08", "555-0203", "Connected", "Application submitted during call.", clients[1], 1, 1, 0),
    row("SL-2004", "Liam Foster", "2026-04-09", "555-0204", "No answer", "No contact.", clients[1], 0, 0, 0),
    row("SL-2005", "Olivia Grant", "2026-04-10", "555-0205", "Connected", "Deposit questions answered.", clients[1], 1, 1, 1),
    row("SL-2006", "Ethan Park", "2026-04-11", "555-0206", "Voicemail", "Left VM — tour reminder.", clients[1], 0, 0, 0),
    row("SL-3001", "Harper Lane", "2026-04-07", "555-0301", "Connected", "Discussed transfer credits.", clients[2], 1, 0, 0),
    row("SL-3002", "Blake Turner", "2026-04-08", "555-0302", "No answer", "Wrong number — updated record.", clients[2], 0, 0, 0),
    row("SL-3003", "Sage Morgan", "2026-04-09", "555-0303", "Connected", "Highly interested — sent viewbook link.", clients[2], 0, 0, 0),
    row("SL-3004", "Reese Dalton", "2026-04-10", "555-0304", "Voicemail", "Left VM regarding open house.", clients[2], 0, 0, 0),
    row("SL-3005", "Finley Hayes", "2026-04-11", "555-0305", "Connected", "Completed deposit over phone guidance.", clients[2], 1, 1, 1),
  ];

  global.OE_DASH_DEMO_DATA = { rows: rows };
})(typeof window !== "undefined" ? window : globalThis);
