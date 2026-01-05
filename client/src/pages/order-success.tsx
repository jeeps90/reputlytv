import { useEffect, useState } from "react";
import { useLocation, Link } from "wouter";
import { CheckCircle2, Loader2, ArrowRight, Package, User } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";

interface Order {
  id: number;
  email: string;
  productType: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  status: string;
  shippingName?: string;
  shippingCity?: string;
  shippingCountry?: string;
}

export default function OrderSuccessPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isAuthenticated } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [order, setOrder] = useState<Order | null>(null);

  useEffect(() => {
    const fetchOrder = async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const sessionId = urlParams.get("session_id");

      if (!sessionId) {
        toast({
          title: "Error",
          description: "No order session found. Please contact support if you were charged.",
          variant: "destructive",
        });
        setIsLoading(false);
        return;
      }

      try {
        const response = await fetch(`/api/orders/session/${sessionId}`, {
          credentials: "include",
        });

        if (response.ok) {
          const orderData = await response.json();
          setOrder(orderData);
        } else {
          toast({
            title: "Order Processing",
            description: "Your order is being processed. You will receive a confirmation email shortly.",
          });
        }
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to retrieve order details. You will receive a confirmation email.",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchOrder();
  }, [toast]);

  const formatPrice = (cents: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(cents / 100);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-lg text-center">
        <CardHeader className="pb-4">
          {isLoading ? (
            <Loader2 className="h-16 w-16 mx-auto text-primary animate-spin" />
          ) : order?.status === 'paid' ? (
            <CheckCircle2 className="h-16 w-16 mx-auto text-green-500" />
          ) : (
            <Package className="h-16 w-16 mx-auto text-primary" />
          )}
          <CardTitle className="text-2xl mt-4" data-testid="heading-order-success">
            {isLoading
              ? "Processing Your Order..."
              : order?.status === 'paid'
              ? "Thank You for Your Order!"
              : "Order Received"}
          </CardTitle>
          <CardDescription className="text-base">
            {isLoading
              ? "Please wait while we confirm your payment."
              : order?.status === 'paid'
              ? "Your Exibit TV Stick order has been confirmed."
              : "Your order is being processed."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {!isLoading && order && (
            <div className="bg-muted/50 rounded-lg p-4 text-left space-y-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Product</span>
                <span className="font-medium">Exibit TV Stick</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Quantity</span>
                <span className="font-medium">{order.quantity}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Unit Price</span>
                <span className="font-medium">{formatPrice(order.unitPriceCents)}</span>
              </div>
              <div className="flex justify-between border-t pt-2">
                <span className="font-semibold">Total</span>
                <span className="font-semibold">{formatPrice(order.totalCents)}</span>
              </div>
              {order.shippingCity && order.shippingCountry && (
                <div className="border-t pt-2">
                  <span className="text-muted-foreground text-sm">Shipping to</span>
                  <p className="font-medium">
                    {order.shippingName && <span>{order.shippingName}<br /></span>}
                    {order.shippingCity}, {order.shippingCountry}
                  </p>
                </div>
              )}
            </div>
          )}

          {!isLoading && (
            <div className="space-y-3">
              {!isAuthenticated ? (
                <>
                  <p className="text-sm text-muted-foreground">
                    Create an account to manage your displays and track your order.
                  </p>
                  <Button
                    onClick={() => setLocation("/app/signup")}
                    className="w-full"
                    data-testid="button-create-account"
                  >
                    <User className="mr-2 h-4 w-4" />
                    Create Your Account
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setLocation("/app/login")}
                    className="w-full"
                    data-testid="button-sign-in"
                  >
                    Already have an account? Sign In
                  </Button>
                </>
              ) : (
                <Button
                  onClick={() => setLocation("/app/dashboard")}
                  className="w-full"
                  data-testid="button-go-to-dashboard"
                >
                  Go to Dashboard
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              )}
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            A confirmation email will be sent to {order?.email || "your email address"}.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
