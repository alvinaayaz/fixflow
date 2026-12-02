"use client";

import { useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import { ArrowDownToLine, Check, CircleHelp, FileSpreadsheet, Search, ShieldCheck, Sparkles, Upload } from "lucide-react";
import { analyzeRows, findingsToCsv, toCsv, type Finding, type RowData } from "@/lib/analyze";