import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Users, Plus, Pencil, Trash2, Loader2, Shield, User, KeyRound } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";

type AppUserSafe = {
  id: number;
  email: string;
  role: string;
};

function UserSelfView() {
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");

  const { data: currentUser, isLoading } = useQuery<AppUserSafe>({
    queryKey: ["/api/user/me"],
  });

  const changePasswordMutation = useMutation({
    mutationFn: (password: string) => apiRequest("PATCH", "/api/user/me/password", { password }),
    onSuccess: () => {
      toast({ title: "Password updated successfully" });
      setChangePasswordOpen(false);
      setNewPassword("");
    },
    onError: (err: any) => {
      toast({ title: "Error updating password", description: err.message, variant: "destructive" });
    },
  });

  const handleChangePassword = () => {
    if (!newPassword.trim()) {
      toast({ title: "Password is required", variant: "destructive" });
      return;
    }
    changePasswordMutation.mutate(newPassword);
  };

  if (isLoading || !currentUser) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="p-3 md:p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Users className={`${isMobile ? "h-5 w-5" : "h-6 w-6"} text-[#9a7352]`} />
        <h1 className={`${isMobile ? "text-lg" : "text-2xl"} font-bold`} data-testid="text-page-heading">My Account</h1>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className={isMobile ? "text-base" : "text-lg"}>Account Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className={`grid ${isMobile ? "grid-cols-1" : "grid-cols-2"} gap-4`}>
            <div>
              <Label className="text-muted-foreground text-xs">Email</Label>
              <p className={`${isMobile ? "text-xs" : "text-sm"} font-medium`} data-testid="text-my-email">{currentUser.email}</p>
            </div>
            <div>
              <Label className="text-muted-foreground text-xs">Role</Label>
              <div className="mt-0.5">
                <Badge
                  variant="outline"
                  className={`text-xs ${
                    currentUser.role === "Administrator"
                    ? "border-amber-500 text-amber-700 bg-amber-50"
                    : currentUser.role === "Super User"
                      ? "border-blue-500 text-blue-700 bg-blue-50"
                      : "border-slate-400 text-slate-600 bg-slate-50"
                  }`}
                  data-testid="badge-my-role"
                >
                  {currentUser.role === "Administrator" ? (
                    <Shield className="h-3 w-3 mr-1" />
                  ) : (
                    <User className="h-3 w-3 mr-1" />
                  )}
                  {currentUser.role}
                </Badge>
              </div>
            </div>
          </div>
          <div className="pt-2">
            <Button
              variant="outline"
              size={isMobile ? "sm" : "default"}
              onClick={() => setChangePasswordOpen(true)}
              data-testid="button-change-password"
            >
              <KeyRound className="h-4 w-4 mr-1" /> Change Password
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen}>
        <DialogContent className={isMobile ? "w-[95vw] rounded-md" : ""}>
          <DialogHeader>
            <DialogTitle className={isMobile ? "text-lg" : "text-xl"}>Change Password</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="new-password" className={isMobile ? "text-xs" : "text-sm"}>New Password</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                data-testid="input-new-password"
                className={isMobile ? "text-sm" : ""}
              />
            </div>
            <Button
              onClick={handleChangePassword}
              disabled={changePasswordMutation.isPending}
              className="w-full bg-[#9a7352] hover:bg-[#8a6342] text-white"
              data-testid="button-submit-change-password"
              size={isMobile ? "sm" : "default"}
            >
              {changePasswordMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
              Update Password
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AdminUserView() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const [addOpen, setAddOpen] = useState(false);
  const [editUser, setEditUser] = useState<AppUserSafe | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const [addEmail, setAddEmail] = useState("");
  const [addPassword, setAddPassword] = useState("");
  const [addRole, setAddRole] = useState("User");

  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editRole, setEditRole] = useState("User");

  const { data: users = [], isLoading } = useQuery<AppUserSafe[]>({
    queryKey: ["/api/admin/users"],
  });

  const createMutation = useMutation({
    mutationFn: (data: { email: string; password: string; role: string }) =>
      apiRequest("POST", "/api/admin/users", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      setAddOpen(false);
      setAddEmail("");
      setAddPassword("");
      setAddRole("User");
      toast({ title: "User created successfully" });
    },
    onError: (err: any) => {
      toast({ title: "Error creating user", description: err.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, ...data }: { id: number; email?: string; password?: string; role?: string }) =>
      apiRequest("PATCH", `/api/admin/users/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      setEditUser(null);
      toast({ title: "User updated successfully" });
    },
    onError: (err: any) => {
      toast({ title: "Error updating user", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/admin/users/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      setDeleteId(null);
      toast({ title: "User deleted successfully" });
    },
    onError: (err: any) => {
      toast({ title: "Error deleting user", description: err.message, variant: "destructive" });
    },
  });

  const handleAdd = () => {
    if (!addEmail.trim() || !addPassword.trim()) {
      toast({ title: "Email and password are required", variant: "destructive" });
      return;
    }
    createMutation.mutate({ email: addEmail.trim(), password: addPassword, role: addRole });
  };

  const handleEdit = () => {
    if (!editUser) return;
    const data: any = { id: editUser.id, role: editRole };
    if (editEmail.trim() && editEmail.trim() !== editUser.email) data.email = editEmail.trim();
    if (editPassword.trim()) data.password = editPassword;
    updateMutation.mutate(data);
  };

  const openEdit = (user: AppUserSafe) => {
    setEditUser(user);
    setEditEmail(user.email);
    setEditPassword("");
    setEditRole(user.role);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="p-3 md:p-6 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users className={`${isMobile ? "h-5 w-5" : "h-6 w-6"} text-[#9a7352]`} />
          <h1 className={`${isMobile ? "text-lg" : "text-2xl"} font-bold`} data-testid="text-page-heading">User Administration</h1>
        </div>
        <Button
          onClick={() => setAddOpen(true)}
          className="bg-[#9a7352] hover:bg-[#8a6342] text-white w-full md:w-auto"
          data-testid="button-add-user"
          size={isMobile ? "sm" : "default"}
        >
          <Plus className="h-4 w-4 mr-1" /> Add User
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className={isMobile ? "text-base" : "text-lg"}>Users ({users.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {isMobile ? (
            <div className="space-y-3">
              {[...users].sort((a, b) => a.email.localeCompare(b.email)).map((user) => (
                <div key={user.id} className="p-3 border rounded-md space-y-2" data-testid={`row-user-${user.id}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate" data-testid={`text-user-email-${user.id}`}>{user.email}</p>
                    </div>
                    <Badge
                      variant="outline"
                      className={`text-xs whitespace-nowrap ${
                        user.role === "Administrator"
                          ? "border-amber-500 text-amber-700 bg-amber-50"
                          : user.role === "Super User"
                            ? "border-blue-500 text-blue-700 bg-blue-50"
                            : "border-slate-400 text-slate-600 bg-slate-50"
                      }`}
                      data-testid={`badge-user-role-${user.id}`}
                    >
                      {user.role === "Administrator" ? (
                        <Shield className="h-3 w-3 mr-1" />
                      ) : (
                        <User className="h-3 w-3 mr-1" />
                      )}
                      {user.role}
                    </Badge>
                  </div>
                  <div className="flex gap-2 justify-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEdit(user)}
                      data-testid={`button-edit-user-${user.id}`}
                    >
                      <Pencil className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-500 hover:text-red-700"
                      onClick={() => setDeleteId(user.id)}
                      data-testid={`button-delete-user-${user.id}`}
                    >
                      <Trash2 className="h-4 w-4 mr-1" />
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="w-[100px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...users].sort((a, b) => a.email.localeCompare(b.email)).map((user) => (
                  <TableRow key={user.id} data-testid={`row-user-${user.id}`}>
                    <TableCell data-testid={`text-user-email-${user.id}`}>{user.email}</TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={user.role === "Administrator"
                          ? "border-amber-500 text-amber-700 bg-amber-50"
                          : user.role === "Super User"
                            ? "border-blue-500 text-blue-700 bg-blue-50"
                            : "border-slate-400 text-slate-600 bg-slate-50"
                        }
                        data-testid={`badge-user-role-${user.id}`}
                      >
                        {user.role === "Administrator" ? (
                          <Shield className="h-3 w-3 mr-1" />
                        ) : (
                          <User className="h-3 w-3 mr-1" />
                        )}
                        {user.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openEdit(user)}
                          data-testid={`button-edit-user-${user.id}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-red-500 hover:text-red-700"
                          onClick={() => setDeleteId(user.id)}
                          data-testid={`button-delete-user-${user.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className={isMobile ? "w-[95vw] rounded-md" : ""}>
          <DialogHeader>
            <DialogTitle className={isMobile ? "text-lg" : "text-xl"}>Add New User</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="add-email" className={isMobile ? "text-xs" : "text-sm"}>Email</Label>
              <Input
                id="add-email"
                type="email"
                value={addEmail}
                onChange={(e) => setAddEmail(e.target.value)}
                placeholder="user@heavenscabins.com"
                data-testid="input-add-email"
                className={isMobile ? "text-sm" : ""}
              />
            </div>
            <div>
              <Label htmlFor="add-password" className={isMobile ? "text-xs" : "text-sm"}>Password</Label>
              <Input
                id="add-password"
                type="password"
                value={addPassword}
                onChange={(e) => setAddPassword(e.target.value)}
                placeholder="Enter password"
                data-testid="input-add-password"
                className={isMobile ? "text-sm" : ""}
              />
            </div>
            <div>
              <Label htmlFor="add-role" className={isMobile ? "text-xs" : "text-sm"}>Role</Label>
              <Select value={addRole} onValueChange={setAddRole}>
                <SelectTrigger data-testid="select-add-role" className={isMobile ? "text-sm" : ""}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="User">User</SelectItem>
                  <SelectItem value="Super User">Super User</SelectItem>
                  <SelectItem value="Administrator">Administrator</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={handleAdd}
              disabled={createMutation.isPending}
              className="w-full bg-[#9a7352] hover:bg-[#8a6342] text-white"
              data-testid="button-submit-add-user"
              size={isMobile ? "sm" : "default"}
            >
              {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
              Add User
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editUser} onOpenChange={(open) => !open && setEditUser(null)}>
        <DialogContent className={isMobile ? "w-[95vw] rounded-md" : ""}>
          <DialogHeader>
            <DialogTitle className={isMobile ? "text-lg" : "text-xl"}>Edit User</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="edit-email" className={isMobile ? "text-xs" : "text-sm"}>Email</Label>
              <Input
                id="edit-email"
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                data-testid="input-edit-email"
                className={isMobile ? "text-sm" : ""}
              />
            </div>
            <div>
              <Label htmlFor="edit-password" className={isMobile ? "text-xs" : "text-sm"}>New Password (leave blank to keep current)</Label>
              <Input
                id="edit-password"
                type="password"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="Leave blank to keep current"
                data-testid="input-edit-password"
                className={isMobile ? "text-sm" : ""}
              />
            </div>
            <div>
              <Label htmlFor="edit-role" className={isMobile ? "text-xs" : "text-sm"}>Role</Label>
              <Select value={editRole} onValueChange={setEditRole}>
                <SelectTrigger data-testid="select-edit-role" className={isMobile ? "text-sm" : ""}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="User">User</SelectItem>
                  <SelectItem value="Super User">Super User</SelectItem>
                  <SelectItem value="Administrator">Administrator</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={handleEdit}
              disabled={updateMutation.isPending}
              className="w-full bg-[#9a7352] hover:bg-[#8a6342] text-white"
              data-testid="button-submit-edit-user"
              size={isMobile ? "sm" : "default"}
            >
              {updateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
              Save Changes
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent className={isMobile ? "w-[95vw] rounded-md" : ""}>
          <AlertDialogHeader>
            <AlertDialogTitle className={isMobile ? "text-lg" : "text-xl"}>Delete User?</AlertDialogTitle>
            <AlertDialogDescription className={isMobile ? "text-xs" : "text-sm"}>
              This will permanently remove the user. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className={isMobile ? "flex-col gap-2" : ""}>
            <AlertDialogCancel data-testid="button-cancel-delete" className={isMobile ? "w-full" : ""}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              className="bg-red-600 hover:bg-red-700"
              data-testid="button-confirm-delete"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function UserAdminPage() {
  const { data: authData } = useQuery<{ authenticated: boolean; email: string; role: string }>({
    queryKey: ["/api/auth/me"],
  });

  const isAdmin = authData?.role === "Administrator";

  if (isAdmin) {
    return <AdminUserView />;
  }

  return <UserSelfView />;
}
