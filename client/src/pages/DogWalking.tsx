import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { Trash2, Dog, Calendar, Plus } from "lucide-react";
import type { DogWalk, DogWalkMonthlySummary } from "@shared/schema";

const DOGWALKERS = ["Deepak Thakur", "Karu Yadav"] as const;

function formatDate(dateStr: string): string {
  const [day, month, year] = dateStr.split('/');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day}-${months[parseInt(month) - 1]}-${year}`;
}

function formatMonthYear(monthYear: string): string {
  const [month, year] = monthYear.split('/');
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${months[parseInt(month) - 1]} ${year}`;
}

function getTodayFormatted(): string {
  const today = new Date();
  const day = String(today.getDate()).padStart(2, '0');
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const year = today.getFullYear();
  return `${day}/${month}/${year}`;
}

function getCurrentTime(): string {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export default function DogWalking() {
  const { toast } = useToast();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  
  const [selectedDogwalker, setSelectedDogwalker] = useState<string>("");
  const [walkDate, setWalkDate] = useState(getTodayFormatted());
  const [walkTime, setWalkTime] = useState(getCurrentTime());
  const [notes, setNotes] = useState("");
  
  const { data: walks = [], isLoading: walksLoading } = useQuery<DogWalk[]>({
    queryKey: ['/api/dog-walks'],
  });
  
  const { data: monthlySummaries = [], isLoading: summariesLoading } = useQuery<DogWalkMonthlySummary[]>({
    queryKey: ['/api/dog-walks/monthly-summaries'],
  });
  
  const createWalkMutation = useMutation({
    mutationFn: async (data: { date: string; dogwalker: string; walkTime?: string; notes?: string }) => {
      return apiRequest('/api/dog-walks', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks/monthly-summaries'] });
      toast({ title: "Success", description: "Dog walk recorded successfully" });
      setSelectedDogwalker("");
      setWalkDate(getTodayFormatted());
      setWalkTime(getCurrentTime());
      setNotes("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to record dog walk", variant: "destructive" });
    },
  });
  
  const deleteWalkMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/dog-walks/${id}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks/monthly-summaries'] });
      toast({ title: "Success", description: "Dog walk record deleted" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete record", variant: "destructive" });
    },
  });
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDogwalker) {
      toast({ title: "Error", description: "Please select a dogwalker", variant: "destructive" });
      return;
    }
    createWalkMutation.mutate({
      date: walkDate,
      dogwalker: selectedDogwalker,
      walkTime: walkTime || undefined,
      notes: notes || undefined,
    });
  };
  
  if (walksLoading || summariesLoading) {
    return <div className="text-center py-8">Loading...</div>;
  }
  
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Dog className="h-8 w-8 text-amber-600" />
        <h1 className="text-2xl font-bold text-gray-900">Dog Walking</h1>
      </div>
      
      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Record Dog Walk
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
              <div className="space-y-2">
                <Label htmlFor="dogwalker">Dogwalker</Label>
                <Select value={selectedDogwalker} onValueChange={setSelectedDogwalker}>
                  <SelectTrigger id="dogwalker">
                    <SelectValue placeholder="Select dogwalker" />
                  </SelectTrigger>
                  <SelectContent>
                    {DOGWALKERS.map((walker) => (
                      <SelectItem key={walker} value={walker}>{walker}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="date">Date (DD/MM/YYYY)</Label>
                <Input
                  id="date"
                  value={walkDate}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setWalkDate(e.target.value)}
                  placeholder="DD/MM/YYYY"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="time">Time (optional)</Label>
                <Input
                  id="time"
                  type="time"
                  value={walkTime}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setWalkTime(e.target.value)}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="notes">Notes (optional)</Label>
                <Input
                  id="notes"
                  value={notes}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNotes(e.target.value)}
                  placeholder="Any notes..."
                />
              </div>
              
              <Button type="submit" disabled={createWalkMutation.isPending}>
                {createWalkMutation.isPending ? "Recording..." : "Record Walk"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
      
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Monthly Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          {monthlySummaries.length === 0 ? (
            <p className="text-gray-500 text-center py-4">No dog walk records yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead className="text-center">Deepak Thakur</TableHead>
                  <TableHead className="text-center">Karu Yadav</TableHead>
                  <TableHead className="text-center">Total Walks</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthlySummaries.map((summary) => (
                  <TableRow key={summary.month}>
                    <TableCell className="font-medium">{formatMonthYear(summary.month)}</TableCell>
                    <TableCell className="text-center">{summary.deepakThakurCount}</TableCell>
                    <TableCell className="text-center">{summary.karuYadavCount}</TableCell>
                    <TableCell className="text-center font-semibold">{summary.totalWalks}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader>
          <CardTitle>Recent Dog Walks</CardTitle>
        </CardHeader>
        <CardContent>
          {walks.length === 0 ? (
            <p className="text-gray-500 text-center py-4">No dog walk records yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Dogwalker</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Notes</TableHead>
                  {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {walks.map((walk) => (
                  <TableRow key={walk.id}>
                    <TableCell>{formatDate(walk.date)}</TableCell>
                    <TableCell>{walk.dogwalker}</TableCell>
                    <TableCell>{walk.walkTime || '-'}</TableCell>
                    <TableCell>{walk.notes || '-'}</TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteWalkMutation.mutate(walk.id)}
                          disabled={deleteWalkMutation.isPending}
                        >
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
