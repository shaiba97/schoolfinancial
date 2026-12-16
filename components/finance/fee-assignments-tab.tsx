"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectItem } from "@/components/ui/select";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import type { FeeStructure, SchoolClass } from "@/lib/api/types";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Trash2 } from "lucide-react";

type StudentCandidate = { id: string; name: string; displayLabel: string };

export function FeeAssignmentsTab() {
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedStructureId, setSelectedStructureId] = useState("");
  const [mode, setMode] = useState<"class" | "students">("class");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<StudentCandidate[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<StudentCandidate[]>([]);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [structs, cls] = await Promise.all([
        financialApiFetch<FeeStructure[]>("/fees/structures"),
        financialApiFetch<SchoolClass[]>("/fees/classes"),
      ]);
      setStructures(structs);
      setClasses(cls);
      if (!selectedStructureId && structs.length > 0) {
        setSelectedStructureId(structs[0].id);
      }
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [selectedStructureId]);

  useEffect(() => { load(); }, [load]);

  async function searchStudents(q: string) {
    if (!q.trim()) { setCandidates([]); return; }
    try {
      const res = await financialApiFetch<{ data: StudentCandidate[] }>(
        `/fees/students?q=${encodeURIComponent(q)}&pageSize=20`,
      );
      setCandidates(res.data ?? []);
    } catch {
      setCandidates([]);
    }
  }

  useEffect(() => {
    const handle = setTimeout(() => { searchStudents(query); }, 250);
    return () => clearTimeout(handle);
  }, [query]);

  function addStudent(c: StudentCandidate) {
    if (selectedStudents.some((s) => s.id === c.id)) return;
    setSelectedStudents((prev) => [...prev, c]);
    setQuery("");
    setCandidates([]);
  }

  function removeStudent(id: string) {
    setSelectedStudents((prev) => prev.filter((s) => s.id !== id));
  }

  async function handleAssignClass() {
    if (!selectedStructureId || !selectedClassId) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const res = await financialApiFetch<{ assigned: number }>(
        "/fees/assign-class",
        {
          method: "POST",
          body: JSON.stringify({ feeStructureId: selectedStructureId, classId: selectedClassId }),
        },
      );
      setSuccess(`Assigned to ${res.assigned} student(s).`);
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAssignStudents() {
    if (!selectedStructureId || selectedStudents.length === 0) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      for (const s of selectedStudents) {
        await financialApiFetch("/fees/assign", {
          method: "POST",
          body: JSON.stringify({ studentId: s.id, feeStructureId: selectedStructureId }),
        });
      }
      setSuccess(`Assigned to ${selectedStudents.length} student(s).`);
      setSelectedStudents([]);
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Assign Fee Structure</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {success && <p className="text-sm text-success">{success}</p>}

        <div className="space-y-2">
          <Label>Fee structure</Label>
          <Select value={selectedStructureId} onValueChange={(v) => { if (v) setSelectedStructureId(v); }}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select structure" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {structures.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div className="flex gap-2">
          <Button variant={mode === "class" ? "default" : "outline"} size="sm" onClick={() => setMode("class")}>By class</Button>
          <Button variant={mode === "students" ? "default" : "outline"} size="sm" onClick={() => setMode("students")}>By students</Button>
        </div>

        {mode === "class" && (
          <div className="space-y-2">
            <Label>Class</Label>
            <Select value={selectedClassId} onValueChange={(v) => { if (v) setSelectedClassId(v); }}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select class" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.className}</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <Button onClick={handleAssignClass} disabled={saving || !selectedStructureId || !selectedClassId}>
              {saving ? "Assigning..." : "Assign to class"}
            </Button>
          </div>
        )}

        {mode === "students" && (
          <div className="space-y-2">
            <Label>Search students</Label>
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type a name..." />
            {candidates.length > 0 && (
              <div className="max-h-40 overflow-y-auto rounded-md border">
                {candidates.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-muted"
                    onClick={() => addStudent(c)}
                  >
                    {c.displayLabel}
                  </button>
                ))}
              </div>
            )}
            {selectedStudents.length > 0 && (
              <div className="space-y-1">
                {selectedStudents.map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                    <span>{s.displayLabel}</span>
                    <Button variant="ghost" size="icon" onClick={() => removeStudent(s.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            <Button onClick={handleAssignStudents} disabled={saving || !selectedStructureId || selectedStudents.length === 0}>
              {saving ? "Assigning..." : `Assign to ${selectedStudents.length} student(s)`}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}