import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Upload, FileText, AlertCircle, CheckCircle } from "lucide-react";

interface CSVImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ImportResult {
  successful: number;
  failed: number;
  errors: string[];
}

export default function CSVImportModal({ open, onOpenChange }: CSVImportModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const importCSV = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('csvFile', file);
      
      const response = await fetch('/api/import/csv', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        throw new Error('Import failed');
      }
      
      return response.json();
    },
    onSuccess: (result: ImportResult) => {
      setImportResult(result);
      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      
      if (result.successful > 0) {
        toast({ 
          title: "Import Completed", 
          description: `Successfully imported ${result.successful} leave records` 
        });
      }
      
      if (result.failed > 0) {
        toast({ 
          title: "Import Warnings", 
          description: `${result.failed} records failed to import`, 
          variant: "destructive" 
        });
      }
    },
    onError: () => {
      toast({ 
        title: "Import Failed", 
        description: "Failed to process CSV file", 
        variant: "destructive" 
      });
    },
  });

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setImportResult(null);
    }
  };

  const handleImport = () => {
    if (selectedFile) {
      importCSV.mutate(selectedFile);
    }
  };

  const handleClose = () => {
    setSelectedFile(null);
    setImportResult(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Import Leave Data</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-6">
          {!importResult && (
            <>
              <div>
                <p className="text-sm text-muted-foreground mb-2">
                  Upload a CSV file with the following format:
                </p>
                <div className="bg-muted p-3 rounded-md font-mono text-xs">
                  Employee Name, Start Date, End Date, Reason<br />
                  Priya Sharma, 01-Jan-2024, 05-Jan-2024, Annual Leave<br />
                  Raj Kumar, 15-Feb-2024, 20-Feb-2024, Sick Leave
                </div>
              </div>
              
              <div className="space-y-4">
                <Label htmlFor="csvFile">Select CSV File</Label>
                <div className="border-2 border-dashed border-border rounded-lg p-6 text-center">
                  <Upload className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
                  <div>
                    <Input
                      id="csvFile"
                      type="file"
                      accept=".csv"
                      onChange={handleFileChange}
                      className="sr-only"
                      data-testid="input-csv-file"
                    />
                    <Label 
                      htmlFor="csvFile" 
                      className="cursor-pointer inline-flex items-center px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
                    >
                      Choose File
                    </Label>
                  </div>
                  {selectedFile && (
                    <div className="mt-2 flex items-center justify-center text-sm text-muted-foreground">
                      <FileText className="mr-2 h-4 w-4" />
                      {selectedFile.name}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
          
          {importResult && (
            <div className="space-y-4">
              <div className="bg-muted p-4 rounded-lg">
                <h3 className="font-semibold mb-2">Import Results</h3>
                <div className="space-y-2">
                  <div className="flex items-center text-green-700">
                    <CheckCircle className="mr-2 h-4 w-4" />
                    <span>{importResult.successful} records imported successfully</span>
                  </div>
                  {importResult.failed > 0 && (
                    <div className="flex items-center text-red-700">
                      <AlertCircle className="mr-2 h-4 w-4" />
                      <span>{importResult.failed} records failed</span>
                    </div>
                  )}
                </div>
              </div>
              
              {importResult.errors.length > 0 && (
                <div className="bg-red-50 border border-red-200 p-4 rounded-lg">
                  <h4 className="font-semibold text-red-900 mb-2">Errors:</h4>
                  <div className="text-sm text-red-700 space-y-1 max-h-32 overflow-y-auto">
                    {importResult.errors.map((error, index) => (
                      <div key={index}>{error}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          
          <div className="flex space-x-3">
            <Button 
              variant="outline" 
              className="flex-1"
              onClick={handleClose}
              data-testid="button-close-import"
            >
              {importResult ? "Close" : "Cancel"}
            </Button>
            {!importResult && (
              <Button 
                className="flex-1"
                onClick={handleImport}
                disabled={!selectedFile || importCSV.isPending}
                data-testid="button-import"
              >
                {importCSV.isPending ? "Importing..." : "Import Data"}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
