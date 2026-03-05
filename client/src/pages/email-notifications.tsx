import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Mail, Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import type { EmailNotificationRule } from "@shared/schema";

const TRIGGER_LABELS: Record<string, string> = {
  task_escalated: "Task Escalated",
  task_assigned: "Task Assigned",
  task_completed: "Task Completed",
  task_created: "Task Created",
  recurring_tasks_auto_created: "Recurring Tasks Auto-Created",
};

const RECIPIENT_LABELS: Record<string, string> = {
  all_admins: "All Administrators",
  assigned_person: "Assigned Person",
  triggered_by: "Triggered By User",
  custom: "Custom Emails",
};

const TEMPLATE_PLACEHOLDERS = [
  "{{cabinName}}", "{{cabinId}}", "{{task}}", "{{notes}}",
  "{{priority}}", "{{status}}", "{{assignedTo}}", "{{comment}}",
  "{{photoCount}}", "{{triggeredBy}}", "{{triggeredAt}}", "{{type}}",
  "{{createdCount}}", "{{taskList}}",
];

export default function EmailNotificationsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editRule, setEditRule] = useState<EmailNotificationRule | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);


  const [formName, setFormName] = useState("");
  const [formTrigger, setFormTrigger] = useState("task_escalated");
  const [formEnabled, setFormEnabled] = useState(true);
  const [formRecipientType, setFormRecipientType] = useState("all_admins");
  const [formCustomRecipients, setFormCustomRecipients] = useState("");
  const [formSubject, setFormSubject] = useState("");
  const [formBody, setFormBody] = useState("");

  const { data: rules = [], isLoading } = useQuery<EmailNotificationRule[]>({ queryKey: ["/api/email-rules"] });

  const createMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/email-rules", data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/email-rules"] }); setAddOpen(false); resetForm(); toast({ title: "Email rule created" }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/email-rules/${id}`, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/email-rules"] }); setEditRule(null); resetForm(); toast({ title: "Email rule updated" }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/email-rules/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/email-rules"] }); setDeleteId(null); toast({ title: "Email rule deleted" }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => apiRequest("PATCH", `/api/email-rules/${id}`, { enabled }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/email-rules"] }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  function resetForm() {
    setFormName(""); setFormTrigger("task_escalated"); setFormEnabled(true);
    setFormRecipientType("all_admins"); setFormCustomRecipients("");
    setFormSubject(""); setFormBody("");
  }

  function openEdit(rule: EmailNotificationRule) {
    setEditRule(rule);
    setFormName(rule.name);
    setFormTrigger(rule.trigger);
    setFormEnabled(rule.enabled);
    setFormRecipientType(rule.recipientType);
    setFormCustomRecipients(rule.customRecipients || "");
    setFormSubject(rule.subjectTemplate);
    setFormBody(rule.bodyTemplate);
  }

  function handleSave() {
    const data = {
      name: formName,
      trigger: formTrigger,
      enabled: formEnabled,
      recipientType: formRecipientType,
      customRecipients: formRecipientType === "custom" ? formCustomRecipients : null,
      subjectTemplate: formSubject,
      bodyTemplate: formBody,
    };
    if (editRule) {
      updateMutation.mutate({ id: editRule.id, data });
    } else {
      createMutation.mutate(data);
    }
  }


  const isMobile = useIsMobile();
  const isFormValid = formName.trim() && formSubject.trim() && formBody.trim() && (formRecipientType !== "custom" || formCustomRecipients.trim());
  const isDialogOpen = addOpen || editRule !== null;

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <Mail className="h-6 w-6 text-[#9a7352]" />
        <h1 className="text-2xl font-bold" data-testid="text-page-heading">Email Notifications</h1>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
            <h3 className="text-lg font-semibold" data-testid="text-email-rules-heading">Notification Rules</h3>
            <Button onClick={() => { resetForm(); setAddOpen(true); }} className="bg-[#9a7352] text-white" data-testid="button-add-email-rule">
              <Plus className="w-4 h-4 mr-2" /> Add Rule
            </Button>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : rules.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">No email notification rules configured</div>
          ) : isMobile ? (
            <div className="space-y-3">
              {rules.map((rule) => (
                <Card key={rule.id} data-testid={`row-email-rule-${rule.id}`}>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-sm" data-testid={`text-rule-name-${rule.id}`}>{rule.name}</span>
                      <Badge variant={rule.enabled ? "default" : "secondary"} className="text-xs no-default-hover-elevate">
                        {rule.enabled ? "Active" : "Disabled"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-1 items-center">
                      <Badge variant="outline" className="text-xs no-default-hover-elevate">{TRIGGER_LABELS[rule.trigger] || rule.trigger}</Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {RECIPIENT_LABELS[rule.recipientType] || rule.recipientType}
                      {rule.recipientType === "custom" && rule.customRecipients && (
                        <span className="ml-1">({rule.customRecipients})</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t">
                      <Switch
                        checked={rule.enabled}
                        onCheckedChange={(checked) => toggleMutation.mutate({ id: rule.id, enabled: checked })}
                        data-testid={`switch-email-rule-${rule.id}`}
                      />
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(rule)} data-testid={`button-edit-email-rule-${rule.id}`}>
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => setDeleteId(rule.id)} data-testid={`button-delete-email-rule-${rule.id}`}>
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Trigger</TableHead>
                  <TableHead>Recipients</TableHead>
                  <TableHead>Enabled</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rules.map((rule) => (
                  <TableRow key={rule.id} data-testid={`row-email-rule-${rule.id}`}>
                    <TableCell className="font-medium">{rule.name}</TableCell>
                    <TableCell>{TRIGGER_LABELS[rule.trigger] || rule.trigger}</TableCell>
                    <TableCell>
                      {RECIPIENT_LABELS[rule.recipientType] || rule.recipientType}
                      {rule.recipientType === "custom" && rule.customRecipients && (
                        <span className="text-xs text-muted-foreground ml-1">({rule.customRecipients})</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={rule.enabled}
                        onCheckedChange={(checked) => toggleMutation.mutate({ id: rule.id, enabled: checked })}
                        data-testid={`switch-email-rule-${rule.id}`}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(rule)} data-testid={`button-edit-email-rule-${rule.id}`}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteId(rule.id)} data-testid={`button-delete-email-rule-${rule.id}`}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={(open) => { if (!open) { setAddOpen(false); setEditRule(null); } }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-2">
            <DialogHeader className="p-0"><DialogTitle>{editRule ? "Edit Email Rule" : "Add Email Rule"}</DialogTitle></DialogHeader>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => { setAddOpen(false); setEditRule(null); }} data-testid="button-cancel-email-rule">Cancel</Button>
              <Button
                onClick={handleSave}
                disabled={!isFormValid || createMutation.isPending || updateMutation.isPending}
                className="bg-[#9a7352] text-white"
                data-testid="button-save-email-rule"
              >
                {(createMutation.isPending || updateMutation.isPending) && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {editRule ? "Update" : "Create"}
              </Button>
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <Label>Rule Name</Label>
              <Input value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="e.g., Escalation Alert" data-testid="input-email-rule-name" />
            </div>
            <div>
              <Label>Trigger</Label>
              <Select value={formTrigger} onValueChange={setFormTrigger}>
                <SelectTrigger data-testid="select-email-trigger">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(TRIGGER_LABELS).map(([val, label]) => (
                    <SelectItem key={val} value={val}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label>Enabled</Label>
              <Switch checked={formEnabled} onCheckedChange={setFormEnabled} data-testid="switch-email-rule-enabled" />
            </div>
            <div>
              <Label>Recipient Type</Label>
              <Select value={formRecipientType} onValueChange={setFormRecipientType}>
                <SelectTrigger data-testid="select-email-recipient-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(RECIPIENT_LABELS).map(([val, label]) => (
                    <SelectItem key={val} value={val}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {formRecipientType === "custom" && (
              <div>
                <Label>Custom Recipients (comma-separated emails)</Label>
                <Input value={formCustomRecipients} onChange={(e) => setFormCustomRecipients(e.target.value)} placeholder="user1@example.com, user2@example.com" data-testid="input-custom-recipients" />
              </div>
            )}
            <div>
              <Label>Subject Template</Label>
              <Input value={formSubject} onChange={(e) => setFormSubject(e.target.value)} placeholder="Task Escalated: {{task}} at {{cabinName}}" data-testid="input-email-subject" />
            </div>
            <div>
              <Label>Body Template</Label>
              <Textarea value={formBody} onChange={(e) => setFormBody(e.target.value)} rows={6} placeholder="A task has been escalated..." data-testid="input-email-body" />
            </div>
            <div className="bg-muted p-3 rounded text-sm">
              <p className="font-medium mb-1">Available Placeholders:</p>
              <div className="flex flex-wrap gap-1">
                {TEMPLATE_PLACEHOLDERS.map((p) => (
                  <code key={p} className="bg-background px-1.5 py-0.5 rounded text-xs border">{p}</code>
                ))}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Email Rule?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove this email notification rule. Emails for this trigger will no longer be sent.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid="button-confirm-delete-email-rule">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
