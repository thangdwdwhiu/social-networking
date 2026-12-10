package org.group17.websocket;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.*;
import java.util.List;
@ApplicationScoped
public class RealtimePublisher {
    @Inject TransactionSynchronizationRegistry transactions;
    @Inject ConnectionRegistry connections;
    public void send(List<Long> users, String json) {
        List<Long> recipients=List.copyOf(users);
        if(transactions.getTransactionKey()==null){connections.broadcastToUsers(recipients,json);return;}
        transactions.registerInterposedSynchronization(new Synchronization(){
            public void beforeCompletion() {}
            public void afterCompletion(int status){
                if(status==Status.STATUS_COMMITTED)connections.broadcastToUsers(recipients,json);
            }
        });
    }
}
